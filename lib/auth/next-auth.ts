import { NextAuthOptions } from "next-auth"
import GoogleProvider from "next-auth/providers/google"
import { getDatabase } from "@/lib/mongodb"
import { ensureIndexes, isDuplicate } from "@/lib/indexes"
import type { User } from "@/lib/types"

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.NEXTAUTH_SECRET
  )
}

// Password sign-in is handled only by /api/auth/login, which limits attempts.
function buildProviders(): NextAuthOptions["providers"] {
  const providers: NextAuthOptions["providers"] = []

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.push(
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        authorization: {
          params: {
            prompt: "consent",
            access_type: "offline",
            response_type: "code"
          }
        }
      })
    )
  }

  return providers
}

export const authOptions: NextAuthOptions = {
  providers: buildProviders(),
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        try {
          const db = await getDatabase()
          const email = user.email?.toLowerCase()

          // Accounts are matched by email, so Google must confirm the user owns it.
          const emailVerified = (profile as { email_verified?: boolean } | undefined)?.email_verified
          if (!email || !emailVerified) {
            return false
          }

          // Check if user exists
          const existingUser = await db.collection<User>("users").findOne({
            email: email
          })

          if (existingUser) {
            if (existingUser.status === "inactive") {
              return false
            }

            // Registration does not prove who owns the email. If the password was
            // never confirmed by email, someone else may have set it, so remove it
            // and end its sessions. The owner can set a new one with "Forgot password".
            const dropPassword = Boolean(existingUser.password) && !existingUser.emailVerified

            await db.collection<User>("users").updateOne(
              { _id: existingUser._id },
              {
                ...(dropPassword && { $inc: { tokenVersion: 1 } }),
                $set: {
                  ...(dropPassword && { password: null }),
                  emailVerified: true,
                  image: user.image || existingUser.image,
                  provider: "google",
                  googleId: account.providerAccountId,
                  updatedAt: new Date(),
                }
              }
            )
          } else {
            // Create new user
            await ensureIndexes(db)
            await db.collection("users").insertOne({
              name: user.name || "",
              email: email,
              image: user.image || null,
              provider: "google",
              googleId: account.providerAccountId,
              emailVerified: true,
              role: "user",
              phone: null,
              dob: null,
              password: null, // No password for Google users
              addresses: [],
              createdAt: new Date(),
              updatedAt: new Date(),
            })
          }

          return true
        } catch (error) {
          // The account was created a moment ago by another request. A second
          // try finds it and runs the normal checks for existing accounts.
          if (isDuplicate(error, "email")) return "/login?error=OAuthCallback"
          console.error("Error during Google sign in:", error)
          return false
        }
      }

      return true
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id
        token.email = user.email
        token.name = user.name
        token.picture = user.image
      }

      if (account?.provider === "google") {
        token.provider = "google"
        const db = await getDatabase()
        const dbUser = await db
          .collection<User>("users")
          .findOne({ email: token.email.toLowerCase() }, { projection: { tokenVersion: 1 } })
        token.tokenVersion = dbUser?.tokenVersion ?? 0
      }

      return token
    },
    async session({ session, token }) {
      session.tokenVersion = token.tokenVersion
      if (session.user) {
        session.user.id = token.id as string
        session.user.email = token.email as string
        session.user.name = token.name as string
        session.user.image = token.picture as string
      }

      return session
    }
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  secret: process.env.NEXTAUTH_SECRET,
}

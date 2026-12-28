import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth/next-auth"
import { getDatabase } from "@/lib/mongodb"
import { setUserSessionCookie } from "@/lib/auth"
import { sanitizeNextUrl } from "@/lib/auth-redirect"
import type { User } from "@/lib/types"

/**
 * OAuth Callback Handler
 * Sets JWT cookie after successful OAuth login
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.email) {
      return NextResponse.redirect(new URL("/login?error=OAuthCallback", request.url))
    }

    // Get user from database
    const db = await getDatabase()
    const user = await db.collection<User>("users").findOne({
      email: session.user.email.toLowerCase()
    })

    if (!user) {
      return NextResponse.redirect(new URL("/login?error=OAuthCreateAccount", request.url))
    }

    if (user.status === "inactive") {
      return NextResponse.redirect(new URL("/login?error=AccessDenied", request.url))
    }

    // A Google session from before a password reset must not open a new session.
    if ((session.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      return NextResponse.redirect(new URL("/login", request.url))
    }

    const nextUrl = sanitizeNextUrl(request.nextUrl.searchParams.get("next"))
    const response = NextResponse.redirect(new URL(nextUrl, request.url))
    setUserSessionCookie(response, user)
    return response
  } catch (error) {
    console.error("OAuth callback error:", error)
    return NextResponse.redirect(new URL("/login?error=callback_error", request.url))
  }
}

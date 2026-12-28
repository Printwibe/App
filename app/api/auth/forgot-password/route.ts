import crypto from "node:crypto"
import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import type { User } from "@/lib/types"
import { validateRequestBody } from "@/lib/validate"
import { forgotPasswordSchema } from "@/lib/validations"
import { sendPasswordResetEmail } from "@/lib/email"
import { hashResetToken } from "@/lib/password-reset"
import { getIdentifier, limitRequest } from "@/lib/rate-limit"
import { logError } from "@/lib/logger"

const GENERIC_SUCCESS_MESSAGE =
  "If an account exists for that email, we've sent a password reset link."
const RESET_EXPIRY_MINUTES = 60

export async function POST(request: NextRequest) {
  try {
    const message = "Too many password reset requests. Please try again later."
    const limited = await limitRequest("forgotPasswordIp", getIdentifier(request), message)
    if (limited) return limited

    const validation = await validateRequestBody(forgotPasswordSchema, request)
    if (!validation.success) {
      return validation.error
    }

    const email = validation.data.email.toLowerCase()
    const accountLimited = await limitRequest("forgotPasswordAccount", email, message)
    if (accountLimited) return accountLimited

    const db = await getDatabase()
    const user = await db.collection<User>("users").findOne({ email })

    // Always return generic 200 to prevent account enumeration
    if (!user || user.status === "inactive" || !user._id) {
      return NextResponse.json({ message: GENERIC_SUCCESS_MESSAGE })
    }

    const rawToken = crypto.randomBytes(32).toString("hex")
    const tokenHash = hashResetToken(rawToken)
    const now = new Date()
    const expiresAt = new Date(now.getTime() + RESET_EXPIRY_MINUTES * 60 * 1000)

    const resetsCollection = db.collection("password_resets")
    await resetsCollection.updateMany(
      { userId: user._id, usedAt: null },
      { $set: { usedAt: now } }
    )

    await resetsCollection.insertOne({
      userId: user._id,
      email: user.email,
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: now,
    })

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "")
    const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`

    await sendPasswordResetEmail({
      email: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: RESET_EXPIRY_MINUTES,
    })

    return NextResponse.json({ message: GENERIC_SUCCESS_MESSAGE })
  } catch (error) {
    logError(error, { endpoint: "/api/auth/forgot-password" })
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

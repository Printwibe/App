import crypto from "node:crypto"
import { type NextRequest, NextResponse } from "next/server"
import type { ObjectId } from "mongodb"
import { getDatabase } from "@/lib/mongodb"
import { hashPassword } from "@/lib/auth"
import { resetPasswordSchema } from "@/lib/validations"
import { checkRateLimit, getIdentifier, rateLimits, getRateLimitHeaders } from "@/lib/rate-limit"
import { logError, logWarning } from "@/lib/logger"

interface PasswordResetDoc {
  _id: ObjectId
  userId: ObjectId
  email: string
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex")
}

function validateTokenRecord(record: PasswordResetDoc | null): string | null {
  if (!record) {
    return "Invalid password reset link. Please request a new one."
  }
  if (record.usedAt) {
    return "This password reset link has already been used. Please request a new one."
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    return "This password reset link has expired. Please request a new one."
  }
  return null
}

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token")?.trim()
    if (!token) {
      return NextResponse.json(
        { valid: false, error: "Invalid password reset link. Please request a new one." },
        { status: 400 }
      )
    }

    const db = await getDatabase()
    const record = await db
      .collection<PasswordResetDoc>("password_resets")
      .findOne({ tokenHash: hashResetToken(token) })

    const error = validateTokenRecord(record)
    if (error) {
      return NextResponse.json({ valid: false, error }, { status: 400 })
    }

    return NextResponse.json({ valid: true })
  } catch (error) {
    logError(error, { endpoint: "GET /api/auth/reset-password" })
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const identifier = `reset-password:${getIdentifier(request)}`
    const rateLimit = checkRateLimit(identifier, rateLimits.auth)

    if (!rateLimit.allowed) {
      logWarning("Rate limit exceeded for reset-password", { identifier })
      return NextResponse.json(
        { error: "Too many password reset attempts. Please try again later." },
        {
          status: 429,
          headers: getRateLimitHeaders(rateLimit.remaining, rateLimit.resetTime),
        }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 })
    }

    const parsed = resetPasswordSchema.safeParse(body)
    if (!parsed.success) {
      const firstMessage = parsed.error.issues[0]?.message || "Invalid request."
      return NextResponse.json({ error: firstMessage }, { status: 400 })
    }

    const { token, password } = parsed.data
    const tokenHash = hashResetToken(token.trim())

    const db = await getDatabase()
    const resetsCollection = db.collection<PasswordResetDoc>("password_resets")
    const record = await resetsCollection.findOne({ tokenHash })

    const validationError = validateTokenRecord(record)
    if (validationError || !record) {
      return NextResponse.json(
        { error: validationError || "Invalid password reset link. Please request a new one." },
        { status: 400 }
      )
    }

    const now = new Date()
    // Atomically mark the token as used to enforce single-use invalidation
    const claimed = await resetsCollection.findOneAndUpdate(
      { _id: record._id, usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } }
    )

    if (!claimed) {
      return NextResponse.json(
        { error: "This password reset link is invalid, expired, or has already been used." },
        { status: 400 }
      )
    }

    const hashedPassword = await hashPassword(password)
    await db.collection("users").updateOne(
      { _id: record.userId },
      { $set: { password: hashedPassword, updatedAt: now } }
    )

    // Invalidate any other pending reset links for this user
    await resetsCollection.updateMany(
      { userId: record.userId, usedAt: null },
      { $set: { usedAt: now } }
    )

    return NextResponse.json({
      message: "Your password has been reset successfully. You can now sign in.",
    })
  } catch (error) {
    logError(error, { endpoint: "POST /api/auth/reset-password" })
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

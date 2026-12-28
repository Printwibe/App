import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { verifyPassword, generateToken } from "@/lib/auth"
import type { User } from "@/lib/types"
import { validateRequestBody } from "@/lib/validate"
import { loginSchema } from "@/lib/validations"
import { clearLoginLimit, limitLogin } from "@/lib/rate-limit"
import { logError } from "@/lib/logger"

export async function POST(request: NextRequest) {
  try {
    // Validate request body
    const validation = await validateRequestBody(loginSchema, request)
    if (!validation.success) {
      return validation.error
    }

    const { password } = validation.data
    const email = validation.data.email.toLowerCase()

    const limited = await limitLogin(request, "customer", email)
    if (limited) return limited

    const db = await getDatabase()
    const usersCollection = db.collection<User>("users")

    // Find user by email
    // Older accounts may be stored with the capital letters the customer typed.
    const user =
      (await usersCollection.findOne({ email })) ??
      (await usersCollection.findOne({ email: validation.data.email }))
    if (!user) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Check if user has a password (not OAuth user)
    if (!user.password) {
      return NextResponse.json({ error: "This account uses social login. Please sign in with your social account." }, { status: 401 })
    }

    // Verify password
    const isValid = await verifyPassword(password, user.password)
    if (!isValid) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Reject deactivated customer accounts
    if (user.status === "inactive") {
      return NextResponse.json(
        { error: "Your account has been deactivated. Please contact support." },
        { status: 403 }
      )
    }

    await clearLoginLimit(request, "customer", email)

    // Generate JWT token
    const token = generateToken(user._id!.toString(), user.role)

    const response = NextResponse.json({
      message: "Login successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    })

    // Set cookie
    response.cookies.set("auth-token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    })

    return response
  } catch (error) {
    logError(error, { endpoint: "/api/auth/login" })
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { hashPassword } from "@/lib/auth"
import type { User } from "@/lib/types"
import { validateRequestBody } from "@/lib/validate"
import { registerSchema } from "@/lib/validations"
import { isDuplicate } from "@/lib/indexes"
import { getIdentifier, limitRequest } from "@/lib/rate-limit"

export async function POST(request: NextRequest) {
  try {
    const limited = await limitRequest("register", getIdentifier(request))
    if (limited) return limited

    // Validate request body
    const validation = await validateRequestBody(registerSchema, request)
    if (!validation.success) {
      return validation.error
    }

    const { name, phone, password } = validation.data
    // Sign-in, password reset and Google sign-in all look up lowercase emails.
    const email = validation.data.email.toLowerCase()

    const db = await getDatabase()
    const usersCollection = db.collection<User>("users")

    // Check if user already exists
    const existingUser = await usersCollection.findOne({
      email: { $in: [email, validation.data.email] },
    })
    if (existingUser) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 })
    }

    // Hash password
    const hashedPassword = await hashPassword(password)

    // Create new user
    const newUser: User = {
      name,
      email,
      phone: phone || "",
      password: hashedPassword,
      role: "user",
      addresses: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    const result = await usersCollection.insertOne(newUser)

    return NextResponse.json(
      {
        message: "User registered successfully",
        userId: result.insertedId,
      },
      { status: 201 },
    )
  } catch (error) {
    // Two sign-ups with the same email arrived together.
    if (isDuplicate(error, "email")) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 })
    }
    console.error("Registration error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

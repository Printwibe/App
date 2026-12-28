import { type NextRequest, NextResponse } from "next/server"
import { hashPassword, setUserSessionCookie, verifyPassword } from "@/lib/auth"
import { getRequestUser } from "@/lib/checkout"
import { limitRequest } from "@/lib/rate-limit"
import { getDatabase } from "@/lib/mongodb"
import type { User } from "@/lib/types"

export async function PUT(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request, db)
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const limited = await limitRequest("changePassword", String(user._id))
    if (limited) return limited

    const body = await request.json()
    const { currentPassword, newPassword } = body

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
    }

    if (!user.password) {
      return NextResponse.json({ error: "Invalid password state" }, { status: 400 })
    }

    const isValid = await verifyPassword(currentPassword, user.password)
    if (!isValid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 })
    }

    const hashedPassword = await hashPassword(newPassword)

    // Raising tokenVersion signs out every other device.
    const updated = await db.collection<User>("users").findOneAndUpdate(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          updatedAt: new Date(),
        },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: "after" },
    )

    const response = NextResponse.json({ message: "Password updated successfully" })
    if (updated) setUserSessionCookie(response, updated)
    return response
  } catch (error) {
    console.error("Password update error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

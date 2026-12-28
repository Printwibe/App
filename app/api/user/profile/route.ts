import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/auth"
import { validateRequestBody } from "@/lib/validate"
import { updateProfileSchema } from "@/lib/validations"

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request)
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { password: _password, ...safeUser } = user
    return NextResponse.json(safeUser)
  } catch (error) {
    console.error("Profile fetch error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const validation = await validateRequestBody(updateProfileSchema, request)
    if (!validation.success) return validation.error

    const { name, phone, dob } = validation.data
    const updateFields = {
      ...(name !== undefined && { name }),
      ...(phone !== undefined && { phone }),
      ...(dob !== undefined && { dob: dob || null }),
      updatedAt: new Date(),
    }

    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: updateFields },
    )

    return NextResponse.json({ message: "Profile updated successfully" })
  } catch (error) {
    console.error("Profile update error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

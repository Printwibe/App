import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/checkout"

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request, db)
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
    const user = await getRequestUser(request, db)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const updateFields: Record<string, unknown> = {
      updatedAt: new Date(),
    }

    if (body.name !== undefined) {
      updateFields.name = body.name
    }
    if (body.phone !== undefined) {
      updateFields.phone = body.phone
    }
    if (body.dob !== undefined) {
      updateFields.dob = body.dob ? new Date(body.dob) : null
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

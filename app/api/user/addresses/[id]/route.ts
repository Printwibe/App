import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/auth"
import { validateRequestBody } from "@/lib/validate"
import { addressSchema } from "@/lib/validations"
import { ObjectId } from "mongodb"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid address ID" }, { status: 400 })
    }

    const validation = await validateRequestBody(addressSchema, request)
    if (!validation.success) return validation.error
    const address = validation.data
    const addressId = new ObjectId(id)

    // If setting as default, unset other defaults first
    if (address.isDefault) {
      await db
        .collection("users")
        .updateOne({ _id: user._id }, { $set: { "addresses.$[].isDefault": false } })
    }

    const result = await db.collection("users").updateOne(
      { _id: user._id, "addresses._id": addressId },
      {
        $set: {
          "addresses.$": { _id: addressId, ...address },
          updatedAt: new Date(),
        },
      },
    )

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 })
    }

    return NextResponse.json({ message: "Address updated" })
  } catch (error) {
    console.error("Address update error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid address ID" }, { status: 400 })
    }

    const result = await db
      .collection("users")
      .updateOne(
        { _id: user._id },
        {
          $pull: { addresses: { _id: new ObjectId(id) } } as any,
          $set: { updatedAt: new Date() },
        },
      )

    if (result.modifiedCount === 0) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 })
    }

    return NextResponse.json({ message: "Address deleted" })
  } catch (error) {
    console.error("Address delete error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

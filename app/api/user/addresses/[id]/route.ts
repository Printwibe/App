import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/checkout"
import { ObjectId } from "mongodb"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request, db)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid address ID" }, { status: 400 })
    }

    const body = await request.json()
    const { type, house, street, city, state, postalCode, country, isDefault } = body
    const addressId = new ObjectId(id)

    // If setting as default, unset other defaults first
    if (isDefault) {
      await db
        .collection("users")
        .updateOne({ _id: user._id }, { $set: { "addresses.$[].isDefault": false } })
    }

    const result = await db.collection("users").updateOne(
      { _id: user._id, "addresses._id": addressId },
      {
        $set: {
          "addresses.$.type": type,
          "addresses.$.house": house,
          "addresses.$.street": street,
          "addresses.$.city": city,
          "addresses.$.state": state,
          "addresses.$.postalCode": postalCode,
          "addresses.$.country": country || "India",
          "addresses.$.isDefault": Boolean(isDefault),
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
    const user = await getRequestUser(request, db)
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

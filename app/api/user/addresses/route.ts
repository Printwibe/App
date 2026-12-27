import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/checkout"
import { ObjectId } from "mongodb"

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request, db)
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    return NextResponse.json(user.addresses || [])
  } catch (error) {
    console.error("Addresses fetch error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request, db)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { type, house, street, city, state, postalCode, country, isDefault } = body

    const addressId = new ObjectId()
    const newAddress = {
      _id: addressId,
      type,
      house,
      street,
      city,
      state,
      postalCode,
      country: country || "India",
      isDefault: Boolean(isDefault),
    }

    // If setting as default, unset other defaults first
    if (newAddress.isDefault) {
      await db
        .collection("users")
        .updateOne({ _id: user._id }, { $set: { "addresses.$[].isDefault": false } })
    }

    await db
      .collection("users")
      .updateOne(
        { _id: user._id },
        {
          $push: { addresses: newAddress } as any,
          $set: { updatedAt: new Date() },
        },
      )

    return NextResponse.json({ message: "Address added", address: newAddress })
  } catch (error) {
    console.error("Address add error:", error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

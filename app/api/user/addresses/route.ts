import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { getRequestUser } from "@/lib/auth"
import { validateRequestBody } from "@/lib/validate"
import { addressSchema } from "@/lib/validations"
import { ObjectId } from "mongodb"

const MAX_ADDRESSES = 20

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase()
    const user = await getRequestUser(request)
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
    const user = await getRequestUser(request)
    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const validation = await validateRequestBody(addressSchema, request)
    if (!validation.success) return validation.error
    if ((user.addresses?.length ?? 0) >= MAX_ADDRESSES) {
      return NextResponse.json(
        { error: `You can save at most ${MAX_ADDRESSES} addresses` },
        { status: 400 },
      )
    }

    const newAddress = { _id: new ObjectId(), ...validation.data }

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

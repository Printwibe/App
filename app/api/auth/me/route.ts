import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { getRequestUser } from "@/lib/checkout"
import { getDatabase } from "@/lib/mongodb"

export async function GET(request?: NextRequest) {
  try {
    let user = null
    if (request) {
      const token = request.cookies.get("auth-token")?.value
      if (token) {
        const db = await getDatabase()
        user = await getRequestUser(request, db)
      }
    } else {
      user = await getCurrentUser()
    }

    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 200 })
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        addresses: user.addresses,
      },
    })
  } catch (error) {
    console.error("Auth check error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

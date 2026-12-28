import { type NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request)

    if (!admin) {
      const response = NextResponse.json({ error: "Not authenticated" }, { status: 401 })
      // Remove an expired or revoked session so the login page can be used.
      response.cookies.delete("admin-token")
      return response
    }

    return NextResponse.json({
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        status: admin.status,
      },
    })
  } catch (error) {
    console.error("Error fetching admin:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

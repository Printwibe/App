import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { containsText, getPaging } from "@/lib/search"
import { requireAdmin } from "@/lib/admin-auth"
import type { User } from "@/lib/types"

/**
 * GET /api/v1/admin/users
 * Get all users (admin only)
 */
export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get query parameters
    const searchParams = request.nextUrl.searchParams
    const { page, limit, skip } = getPaging(searchParams)
    const search = searchParams.get("search") || ""
    const role = searchParams.get("role") // Filter by role

    const db = await getDatabase()
    const usersCollection = db.collection<User>("users")

    // Build filter
    const filter: Record<string, unknown> = {}
    
    if (search) {
      filter.$or = [
        { name: containsText(search) },
        { email: containsText(search) },
      ]
    }

    if (role) {
      filter.role = role
    }

    // Get total count
    const total = await usersCollection.countDocuments(filter)

    // Get users (exclude password)
    const users = await usersCollection
      .find(filter)
      .project({ password: 0 })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray()

    return NextResponse.json({
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error("Admin users fetch error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { ADMIN_SESSION_SECONDS, generateAdminToken, verifyLoginPassword } from "@/lib/auth"
import type { Admin } from "@/lib/types"
import { validateRequestBody } from "@/lib/validate"
import { loginSchema } from "@/lib/validations"
import { clearLoginLimit, limitLogin } from "@/lib/rate-limit"
import { logError } from "@/lib/logger"

export async function POST(request: NextRequest) {
  try {
    // The schema only accepts text, so a database operator such as
    // {"$ne": null} can never reach the query below.
    const validation = await validateRequestBody(loginSchema, request)
    if (!validation.success) return validation.error

    const { password } = validation.data
    const email = validation.data.email.toLowerCase()

    const limited = await limitLogin(request, "admin", email)
    if (limited) return limited

    const db = await getDatabase()
    const admins = db.collection<Admin>("admins")
    const admin =
      (await admins.findOne({ email })) ?? (await admins.findOne({ email: validation.data.email }))

    // One answer for every failure, so nobody can find out which emails are admins.
    const isValid = await verifyLoginPassword(password, admin?.password)
    if (!admin || !isValid || admin.status !== "active") {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    await clearLoginLimit(request, "admin", email)

    const response = NextResponse.json({
      message: "Admin login successful",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
      },
    })
    response.cookies.set("admin-token", generateAdminToken(admin._id!.toString(), admin.tokenVersion), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: ADMIN_SESSION_SECONDS,
    })
    return response
  } catch (error) {
    logError(error, { endpoint: "/api/v1/admin/auth/login" })
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

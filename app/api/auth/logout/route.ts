import { NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function POST() {
  try {
    const cookieStore = await cookies()
    
    // Delete the auth token cookie with all possible options to ensure cleanup
    cookieStore.set("auth-token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
      path: "/",
    })

    // Also end the Google session, or /api/auth/callback would sign in again.
    cookieStore.delete("next-auth.session-token")
    cookieStore.set("__Secure-next-auth.session-token", "", { secure: true, maxAge: 0, path: "/" })

    return NextResponse.json({ message: "Logged out successfully" })
  } catch (error) {
    console.error("Logout error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

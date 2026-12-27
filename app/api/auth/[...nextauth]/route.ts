import NextAuth from "next-auth"
import { NextResponse, type NextRequest } from "next/server"
import { authOptions, isGoogleOAuthConfigured } from "@/lib/auth/next-auth"

const nextAuthHandler = NextAuth(authOptions)

type RouteContext = {
  params: Promise<{ nextauth?: string[] }>
}

async function handleUnconfigured(request: NextRequest, context: RouteContext) {
  const params = await context.params
  const action = params?.nextauth?.[0] ?? ""

  if (request.method === "GET") {
    if (action === "session" || action === "providers") {
      return NextResponse.json({}, { status: 200 })
    }
    if (action === "csrf") {
      return NextResponse.json({ csrfToken: "" }, { status: 200 })
    }
  }

  if (request.method === "POST" && action === "_log") {
    return NextResponse.json({ ok: true }, { status: 200 })
  }

  return NextResponse.json(
    { error: "Google sign-in is not configured." },
    { status: 503 }
  )
}

export async function GET(request: NextRequest, context: RouteContext) {
  if (!isGoogleOAuthConfigured()) {
    return handleUnconfigured(request, context)
  }
  return nextAuthHandler(request, context)
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!isGoogleOAuthConfigured()) {
    return handleUnconfigured(request, context)
  }
  return nextAuthHandler(request, context)
}

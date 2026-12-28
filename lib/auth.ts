import { getDatabase } from "./mongodb"
import type { User } from "./types"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { cookies } from "next/headers"
import type { NextRequest, NextResponse } from "next/server"
import { ObjectId, type WithId } from "mongodb"
import { env } from "./env"

const JWT_SECRET = env.JWT_SECRET
const ADMIN_JWT_SECRET = env.ADMIN_JWT_SECRET

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword)
}

let dummyHash: Promise<string> | undefined

/**
 * Password check for login routes. It takes the same time when the account
 * does not exist, so response times do not show which emails are registered.
 */
export async function verifyLoginPassword(password: string, hash?: string): Promise<boolean> {
  dummyHash ??= hashPassword("no-such-account")
  const matches = await verifyPassword(password, hash || (await dummyHash))
  return Boolean(hash) && matches
}

export const USER_SESSION_SECONDS = 60 * 60 * 24 * 7

export function generateToken(userId: string, role: string, tokenVersion = 0): string {
  return jwt.sign({ userId, role, tokenVersion }, JWT_SECRET, { expiresIn: USER_SESSION_SECONDS })
}

interface UserToken {
  userId: string
  role: string
  tokenVersion?: number
}

export function verifyToken(token: string): UserToken | null {
  try {
    return jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] }) as UserToken
  } catch {
    return null
  }
}

/**
 * Loads the customer a session token belongs to. Returns null when the account
 * is gone or deactivated, or when the session was revoked. Raising the
 * account's `tokenVersion` revokes every session issued before.
 */
export async function getUserFromToken(token: string): Promise<WithId<User> | null> {
  const decoded = verifyToken(token)
  if (!decoded || !ObjectId.isValid(decoded.userId)) return null

  const db = await getDatabase()
  const user = await db.collection<User>("users").findOne({ _id: new ObjectId(decoded.userId) })
  if (!user || user.status === "inactive") return null
  if ((user.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)) return null
  return user
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get("auth-token")?.value
  return token ? getUserFromToken(token) : null
}

/** The signed-in customer in an API route, or null. Every customer route must use this. */
export async function getRequestUser(request: NextRequest): Promise<WithId<User> | null> {
  const token = request.cookies.get("auth-token")?.value
  return token ? getUserFromToken(token) : null
}

export function setUserSessionCookie(response: NextResponse, user: User): void {
  const token = generateToken(String(user._id), user.role || "user", user.tokenVersion)
  response.cookies.set("auth-token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: USER_SESSION_SECONDS,
    path: "/",
  })
}

/** Admin sessions are short because an admin can see every customer and order. */
export const ADMIN_SESSION_SECONDS = 60 * 60 * 8

export function generateAdminToken(adminId: string, tokenVersion = 0): string {
  return jwt.sign({ adminId, type: "admin", tokenVersion }, ADMIN_JWT_SECRET, {
    expiresIn: ADMIN_SESSION_SECONDS,
  })
}

/**
 * Checks only the signature and token type. Routes must use requireAdmin()
 * from lib/admin-auth.ts, which also checks that the account is still active.
 */
export function verifyAdminToken(
  token: string
): { adminId: string; type: "admin"; tokenVersion?: number } | null {
  try {
    const decoded = jwt.verify(token, ADMIN_JWT_SECRET, { algorithms: ["HS256"] })
    if (typeof decoded === "string" || decoded.type !== "admin") return null
    if (typeof decoded.adminId !== "string") return null
    return decoded as unknown as { adminId: string; type: "admin"; tokenVersion?: number }
  } catch {
    return null
  }
}

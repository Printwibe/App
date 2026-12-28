import { getDatabase } from "./mongodb"
import type { User } from "./types"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { cookies } from "next/headers"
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

export function generateToken(userId: string, role: string): string {
  return jwt.sign({ userId, role }, JWT_SECRET, { expiresIn: "7d" })
}

export function verifyToken(token: string): { userId: string; role: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string; role: string }
  } catch {
    return null
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get("auth-token")?.value

  if (!token) return null

  const decoded = verifyToken(token)
  if (!decoded) return null

  const db = await getDatabase()
  const user = await db.collection<User>("users").findOne({
    _id: { $eq: new (await import("mongodb")).ObjectId(decoded.userId) },
  })

  if (!user || user.status === "inactive") return null

  return user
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

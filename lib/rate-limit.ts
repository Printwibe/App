import crypto from "node:crypto"
import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { ensureIndexes } from "@/lib/indexes"

interface RateLimitDoc {
  _id: string
  count: number
  resetAt: Date
}

interface RateLimitConfig {
  windowMs: number // Time window in milliseconds
  maxRequests: number // Max requests per window
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetTime: number
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

/**
 * Limits per route. IP limits are generous because many Indian mobile users
 * share one IP address; account limits are strict.
 */
export const rateLimits = {
  loginIp: { windowMs: 15 * MINUTE, maxRequests: 30 },
  loginIpAccount: { windowMs: 15 * MINUTE, maxRequests: 5 },
  loginAccount: { windowMs: 15 * MINUTE, maxRequests: 50 },
  register: { windowMs: HOUR, maxRequests: 10 },
  forgotPasswordIp: { windowMs: 15 * MINUTE, maxRequests: 10 },
  forgotPasswordAccount: { windowMs: HOUR, maxRequests: 3 },
  resetPassword: { windowMs: 15 * MINUTE, maxRequests: 10 },
  changePassword: { windowMs: 15 * MINUTE, maxRequests: 10 },
  upload: { windowMs: 10 * MINUTE, maxRequests: 30 },
  promo: { windowMs: 10 * MINUTE, maxRequests: 30 },
  payment: { windowMs: HOUR, maxRequests: 30 },
  order: { windowMs: HOUR, maxRequests: 30 },
  bulkUpload: { windowMs: 10 * MINUTE, maxRequests: 10 },
  bulkQuote: { windowMs: HOUR, maxRequests: 10 },
  contact: { windowMs: HOUR, maxRequests: 5 },
  // One request per visit, but many phones can share one IP address.
  visit: { windowMs: HOUR, maxRequests: 600 },
  errorAlert: { windowMs: HOUR, maxRequests: 1 },
  errorAlertTotal: { windowMs: HOUR, maxRequests: 10 },
} satisfies Record<string, RateLimitConfig>

export type RateLimitName = keyof typeof rateLimits

/**
 * Counts one request against a limit. Counters live in MongoDB so that every
 * server instance shares them and restarts do not clear them.
 */
export async function checkRateLimit(
  name: RateLimitName,
  subject: string
): Promise<RateLimitResult> {
  const config = rateLimits[name]
  // Hash the subject so IP addresses and emails are not stored in plain text.
  const _id = `${name}:${crypto.createHash("sha256").update(subject).digest("hex")}`
  const db = await getDatabase()
  await ensureIndexes(db)

  const now = new Date()
  const nextReset = new Date(now.getTime() + config.windowMs)
  const isActive = { $gt: ["$resetAt", now] }
  const increment = () =>
    db.collection<RateLimitDoc>("rateLimits").findOneAndUpdate(
      { _id },
      [
        {
          $set: {
            count: { $cond: [isActive, { $add: ["$count", 1] }, 1] },
            resetAt: { $cond: [isActive, "$resetAt", nextReset] },
          },
        },
      ],
      { upsert: true, returnDocument: "after" }
    )

  let doc: RateLimitDoc | null
  try {
    doc = await increment()
  } catch (error) {
    // Two first requests can race on the insert; the second one then updates.
    if ((error as { code?: number }).code !== 11000) throw error
    doc = await increment()
  }

  const count = doc?.count ?? 1
  return {
    allowed: count <= config.maxRequests,
    remaining: Math.max(0, config.maxRequests - count),
    resetTime: (doc?.resetAt ?? nextReset).getTime(),
  }
}

/** Returns a 429 response when the limit is reached, otherwise null. */
export async function limitRequest(
  name: RateLimitName,
  subject: string,
  message = "Too many requests. Please wait a while and try again."
): Promise<NextResponse | null> {
  const result = await checkRateLimit(name, subject)
  if (result.allowed) return null
  return NextResponse.json(
    { error: message, resetTime: new Date(result.resetTime).toISOString() },
    { status: 429, headers: getRateLimitHeaders(result.remaining, result.resetTime) }
  )
}

/** Clears one counter, for example after a successful login. */
export async function clearRateLimit(name: RateLimitName, subject: string): Promise<void> {
  const _id = `${name}:${crypto.createHash("sha256").update(subject).digest("hex")}`
  const db = await getDatabase()
  await db.collection<RateLimitDoc>("rateLimits").deleteOne({ _id })
}

/**
 * Client IP address. Vercel overwrites X-Forwarded-For, so its first value can
 * be trusted there. Elsewhere clients can add fake values at the front, so use
 * the last one, which the nearest proxy added.
 */
export function getIdentifier(request: Request): string {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean)
  const ip = process.env.VERCEL ? forwarded[0] : forwarded.at(-1)
  return ip || request.headers.get("x-real-ip")?.trim() || "unknown"
}

/** Login attempts are limited by IP, by account, and by both together. */
export async function limitLogin(
  request: Request,
  audience: "customer" | "admin",
  email: string
): Promise<NextResponse | null> {
  const message = "Too many login attempts. Please try again later."
  const ip = getIdentifier(request)
  return (
    (await limitRequest("loginIp", `${audience}:${ip}`, message)) ??
    (await limitRequest("loginIpAccount", `${audience}:${ip}:${email}`, message)) ??
    (await limitRequest("loginAccount", `${audience}:${email}`, message))
  )
}

export async function clearLoginLimit(
  request: Request,
  audience: "customer" | "admin",
  email: string
): Promise<void> {
  await clearRateLimit("loginIpAccount", `${audience}:${getIdentifier(request)}:${email}`)
}

/**
 * Create rate limit response headers
 */
export function getRateLimitHeaders(
  remaining: number,
  resetTime: number
): Record<string, string> {
  return {
    "X-RateLimit-Remaining": remaining.toString(),
    "X-RateLimit-Reset": new Date(resetTime).toISOString(),
    "Retry-After": Math.ceil((resetTime - Date.now()) / 1000).toString(),
  }
}

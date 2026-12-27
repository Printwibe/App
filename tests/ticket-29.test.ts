import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function jsonRequest(url: string, method: string, body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers["cookie"] = cookie;
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function createSeededUser(overrides: Record<string, unknown> = {}) {
  const { getDatabase } = await import("@/lib/mongodb");
  const { hashPassword } = await import("@/lib/auth");
  const db = await getDatabase();
  const password = overrides.plainPassword ? String(overrides.plainPassword) : "OldPassword123";
  const hashedPassword = await hashPassword(password);
  const userId = new ObjectId();
  const email = overrides.email ? String(overrides.email).toLowerCase() : `user-${userId.toString()}@example.com`;

  const doc = {
    _id: userId,
    name: "Priya Nair",
    email,
    phone: "+91 98765 00000",
    password: hashedPassword,
    role: "user" as const,
    status: "active" as const,
    addresses: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
  delete (doc as Record<string, unknown>).plainPassword;

  await db.collection("users").insertOne(doc);
  return { db, userId, email, password, doc };
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

describe("Ticket #29: Auth hygiene, ?next= redirects & forgot/reset password", () => {
  before(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    const { resetRateLimits } = await import("@/lib/rate-limit");
    resetRateLimits();
  });

  after(async () => {
    await stopTestDb();
  });

  describe("NextAuth unconfigured hygiene", () => {
    it("reports Google OAuth unconfigured and serves 200 for /api/auth/session and /api/auth/_log", async () => {
      const prevClientId = process.env.GOOGLE_CLIENT_ID;
      const prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;
      const prevNextAuthSecret = process.env.NEXTAUTH_SECRET;
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
      delete process.env.NEXTAUTH_SECRET;

      try {
        const { isGoogleOAuthConfigured } = await import("@/lib/auth/next-auth");
        assert.equal(isGoogleOAuthConfigured(), false);

        const { GET, POST } = await import("@/app/api/auth/[...nextauth]/route");

        const sessionRes = await GET(
          new NextRequest("http://localhost:3000/api/auth/session"),
          { params: Promise.resolve({ nextauth: ["session"] }) }
        );
        assert.equal(sessionRes.status, 200);
        const sessionData = await sessionRes.json();
        assert.deepEqual(sessionData, {});

        const logRes = await POST(
          jsonRequest("http://localhost:3000/api/auth/_log", "POST", { code: "CLIENT_FETCH_ERROR" }),
          { params: Promise.resolve({ nextauth: ["_log"] }) }
        );
        assert.equal(logRes.status, 200);
      } finally {
        if (prevClientId !== undefined) process.env.GOOGLE_CLIENT_ID = prevClientId;
        if (prevClientSecret !== undefined) process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;
        if (prevNextAuthSecret !== undefined) process.env.NEXTAUTH_SECRET = prevNextAuthSecret;
      }
    });
  });

  describe("?next= redirect preservation & auth error messages", () => {
    it("sanitizes ?next= to safe relative paths and rejects open redirects", async () => {
      const { sanitizeNextUrl, getAuthErrorMessage } = await import("@/lib/auth-redirect");

      assert.equal(sanitizeNextUrl("/checkout"), "/checkout");
      assert.equal(sanitizeNextUrl("/profile/orders/123?tab=invoice"), "/profile/orders/123?tab=invoice");
      assert.equal(sanitizeNextUrl("https://evil.com/phish"), "/");
      assert.equal(sanitizeNextUrl("//evil.com/phish"), "/");
      assert.equal(sanitizeNextUrl("/\\evil.com"), "/");
      assert.equal(sanitizeNextUrl("/login"), "/");
      assert.equal(sanitizeNextUrl("/register"), "/");
      assert.equal(sanitizeNextUrl(null), "/");
      assert.equal(sanitizeNextUrl(""), "/");

      assert.match(getAuthErrorMessage("OAuthAccountNotLinked"), /email and password/i);
      assert.match(getAuthErrorMessage("AccessDenied"), /cancelled|denied|deactivated/i);
      assert.match(getAuthErrorMessage("OAuthCallback"), /google/i);
      assert.match(getAuthErrorMessage("Configuration"), /unavailable/i);
      assert.match(getAuthErrorMessage("UnknownCode"), /sign-in failed/i);
    });

    it("middleware redirects unauthenticated /checkout and /profile requests to /login with ?next=", async () => {
      const { middleware } = await import("@/middleware");

      const checkoutRes = middleware(new NextRequest("http://localhost:3000/checkout"));
      assert.equal(checkoutRes.status, 307);
      const checkoutLoc = new URL(checkoutRes.headers.get("location")!);
      assert.equal(checkoutLoc.pathname, "/login");
      assert.equal(checkoutLoc.searchParams.get("next"), "/checkout");

      const profileRes = middleware(
        new NextRequest("http://localhost:3000/profile/orders?status=shipped")
      );
      assert.equal(profileRes.status, 307);
      const profileLoc = new URL(profileRes.headers.get("location")!);
      assert.equal(profileLoc.pathname, "/login");
      assert.equal(profileLoc.searchParams.get("next"), "/profile/orders?status=shipped");
    });
  });

  describe("Forgot & reset password API lifecycle", () => {
    it("creates an expiring hashed reset token for active users and returns generic 200 for unknown/inactive emails", async () => {
      const { db, userId, email } = await createSeededUser();
      const { email: inactiveEmail } = await createSeededUser({ status: "inactive" });
      const { POST: forgotPOST } = await import("@/app/api/auth/forgot-password/route");

      // Active user
      const res = await forgotPOST(
        jsonRequest("http://localhost:3000/api/auth/forgot-password", "POST", { email })
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.match(String(body.message), /if an account exists/i);

      const resets = await db.collection("password_resets").find({ userId }).toArray();
      assert.equal(resets.length, 1);
      assert.equal(typeof resets[0].tokenHash, "string");
      assert.equal(resets[0].tokenHash.length, 64); // SHA-256 hex digest
      assert.equal(resets[0].usedAt, null);
      assert.ok(resets[0].expiresAt instanceof Date);
      assert.ok(resets[0].expiresAt.getTime() > Date.now() + 30 * 60 * 1000);
      assert.equal((resets[0] as Record<string, unknown>).token, undefined);

      // Unknown email returns same 200 and inserts nothing
      const unknownRes = await forgotPOST(
        jsonRequest("http://localhost:3000/api/auth/forgot-password", "POST", {
          email: "nobody@example.com",
        })
      );
      assert.equal(unknownRes.status, 200);
      const unknownCount = await db
        .collection("password_resets")
        .countDocuments({ email: "nobody@example.com" });
      assert.equal(unknownCount, 0);

      // Inactive user returns 200 and inserts nothing
      const inactiveRes = await forgotPOST(
        jsonRequest("http://localhost:3000/api/auth/forgot-password", "POST", {
          email: inactiveEmail,
        })
      );
      assert.equal(inactiveRes.status, 200);
      const inactiveCount = await db
        .collection("password_resets")
        .countDocuments({ email: inactiveEmail });
      assert.equal(inactiveCount, 0);
    });

    it("validates token on GET and resets password on POST with single-use invalidation", async () => {
      const { db, userId, email, password: oldPassword } = await createSeededUser();
      const rawToken = crypto.randomBytes(32).toString("hex");
      await db.collection("password_resets").insertOne({
        userId,
        email,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        usedAt: null,
        createdAt: new Date(),
      });

      const { GET: resetGET, POST: resetPOST } = await import("@/app/api/auth/reset-password/route");
      const { POST: loginPOST } = await import("@/app/api/auth/login/route");

      // Valid token check
      const checkRes = await resetGET(
        new NextRequest(`http://localhost:3000/api/auth/reset-password?token=${rawToken}`)
      );
      assert.equal(checkRes.status, 200);
      assert.equal((await checkRes.json()).valid, true);

      // Short password rejected (< 8 chars) and token stays unused
      const shortRes = await resetPOST(
        jsonRequest("http://localhost:3000/api/auth/reset-password", "POST", {
          token: rawToken,
          password: "Short7!",
        })
      );
      assert.equal(shortRes.status, 400);
      assert.match(String((await shortRes.json()).error), /8 characters/i);

      // Valid reset succeeds
      const newPassword = "NewStrongPassword9!";
      const okRes = await resetPOST(
        jsonRequest("http://localhost:3000/api/auth/reset-password", "POST", {
          token: rawToken,
          password: newPassword,
        })
      );
      assert.equal(okRes.status, 200);

      // Old password no longer works
      const oldLogin = await loginPOST(
        jsonRequest("http://localhost:3000/api/auth/login", "POST", {
          email,
          password: oldPassword,
        })
      );
      assert.equal(oldLogin.status, 401);

      // New password works for login
      const newLogin = await loginPOST(
        jsonRequest("http://localhost:3000/api/auth/login", "POST", {
          email,
          password: newPassword,
        })
      );
      assert.equal(newLogin.status, 200);

      // Reusing same token is rejected on both GET and POST
      const reuseGet = await resetGET(
        new NextRequest(`http://localhost:3000/api/auth/reset-password?token=${rawToken}`)
      );
      assert.equal(reuseGet.status, 400);
      assert.match(String((await reuseGet.json()).error), /already been used/i);

      const reusePost = await resetPOST(
        jsonRequest("http://localhost:3000/api/auth/reset-password", "POST", {
          token: rawToken,
          password: "AnotherPassword123!",
        })
      );
      assert.equal(reusePost.status, 400);
      assert.match(String((await reusePost.json()).error), /already been used/i);
    });

    it("rejects invalid and expired reset tokens cleanly", async () => {
      const { db, userId, email } = await createSeededUser();
      const expiredToken = crypto.randomBytes(32).toString("hex");
      await db.collection("password_resets").insertOne({
        userId,
        email,
        tokenHash: hashToken(expiredToken),
        expiresAt: new Date(Date.now() - 5 * 60 * 1000),
        usedAt: null,
        createdAt: new Date(Date.now() - 65 * 60 * 1000),
      });

      const { GET: resetGET, POST: resetPOST } = await import("@/app/api/auth/reset-password/route");

      // Invalid token
      const invalidGet = await resetGET(
        new NextRequest("http://localhost:3000/api/auth/reset-password?token=does-not-exist")
      );
      assert.equal(invalidGet.status, 400);
      assert.match(String((await invalidGet.json()).error), /invalid/i);

      const invalidPost = await resetPOST(
        jsonRequest("http://localhost:3000/api/auth/reset-password", "POST", {
          token: "does-not-exist",
          password: "ValidPassword123!",
        })
      );
      assert.equal(invalidPost.status, 400);
      assert.match(String((await invalidPost.json()).error), /invalid/i);

      // Expired token
      const expiredGet = await resetGET(
        new NextRequest(`http://localhost:3000/api/auth/reset-password?token=${expiredToken}`)
      );
      assert.equal(expiredGet.status, 400);
      assert.match(String((await expiredGet.json()).error), /expired/i);

      const expiredPost = await resetPOST(
        jsonRequest("http://localhost:3000/api/auth/reset-password", "POST", {
          token: expiredToken,
          password: "ValidPassword123!",
        })
      );
      assert.equal(expiredPost.status, 400);
      assert.match(String((await expiredPost.json()).error), /expired/i);
    });
  });
});

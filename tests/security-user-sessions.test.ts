import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

let db: Db;
let adminToken: string;
const base = "http://localhost:3000";

async function seedUser(extra: Record<string, unknown> = {}) {
  const { hashPassword } = await import("@/lib/auth");
  const _id = new ObjectId();
  await db.collection("users").insertOne({
    _id,
    name: "Priya",
    email: "priya@example.com",
    password: await hashPassword("old-password"),
    role: "user",
    status: "active",
    addresses: [],
    ...extra,
  });
  return _id;
}

function request(path: string, method: string, body?: unknown, cookie = "") {
  return new NextRequest(`${base}${path}`, {
    method,
    headers: { cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function login(password: string) {
  const { POST } = await import("@/app/api/auth/login/route");
  const res = await POST(
    request("/api/auth/login", "POST", { email: "priya@example.com", password })
  );
  assert.equal(res.status, 200);
  return sessionCookie(res);
}

function sessionCookie(res: Response) {
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function isSignedIn(cookie: string) {
  const { GET } = await import("@/app/api/auth/me/route");
  return (await (await GET(request("/api/auth/me", "GET", undefined, cookie))).json()).authenticated;
}

describe("Customer sessions", () => {
  before(async () => {
    db = (await startTestDb()).db;
    adminToken = await createTestAdminToken();
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("password change signs out other devices and keeps the current one", async () => {
    await seedUser();
    const [phone, laptop] = [await login("old-password"), await login("old-password")];
    const { PUT } = await import("@/app/api/user/password/route");
    const res = await PUT(
      request(
        "/api/user/password",
        "PUT",
        { currentPassword: "old-password", newPassword: "new-password" },
        laptop
      )
    );
    assert.equal(res.status, 200);
    assert.equal(await isSignedIn(phone), false);
    assert.equal(await isSignedIn(laptop), false);
    assert.equal(await isSignedIn(sessionCookie(res)), true);
  });

  it("password reset signs out every device", async () => {
    const userId = await seedUser();
    const cookie = await login("old-password");
    const { hashResetToken } = await import("@/lib/password-reset");
    await db.collection("password_resets").insertOne({
      userId,
      tokenHash: hashResetToken("reset-token"),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    const { POST } = await import("@/app/api/auth/reset-password/route");
    const res = await POST(
      request("/api/auth/reset-password", "POST", {
        token: "reset-token",
        password: "new-password",
        confirmPassword: "new-password",
      })
    );
    assert.equal(res.status, 200);
    assert.equal(await isSignedIn(cookie), false);
    assert.equal(await isSignedIn(await login("new-password")), true);
  });

  it("deactivation ends sessions for good, even after reactivation", async () => {
    const userId = await seedUser();
    const cookie = await login("old-password");
    const { PUT } = await import("@/app/api/v1/admin/users/[id]/route");
    for (const status of ["inactive", "active"]) {
      const res = await PUT(
        request(`/api/v1/admin/users/${userId}`, "PUT", { status }, `admin-token=${adminToken}`),
        { params: Promise.resolve({ id: String(userId) }) }
      );
      assert.equal(res.status, 200);
      assert.equal(await isSignedIn(cookie), false);
    }
  });

  it("deactivated customers cannot use the cart, upload or order routes", async () => {
    const userId = await seedUser();
    const cookie = await login("old-password");
    const cart = await import("@/app/api/cart/route");
    const status = async () => [
      (await cart.GET(request("/api/cart", "GET", undefined, cookie))).status,
      (
        await (await import("@/app/api/user/orders/route")).GET(
          request("/api/user/orders", "GET", undefined, cookie)
        )
      ).status,
    ];
    assert.deepEqual(await status(), [200, 200]);
    await db.collection("users").updateOne({ _id: userId }, { $set: { status: "inactive" } });
    assert.deepEqual(await status(), [401, 401]);
    const upload = await import("@/app/api/upload/route");
    assert.equal((await upload.POST(request("/api/upload", "POST", {}, cookie))).status, 401);
  });

  it("no customer API route trusts the token without loading the account", () => {
    for (const file of fs.readdirSync("app/api", { recursive: true }) as string[]) {
      if (!file.endsWith(".ts")) continue;
      assert.doesNotMatch(fs.readFileSync(path.join("app/api", file), "utf8"), /verifyToken/, file);
    }
  });

  it("Google sign-in removes a password that was never confirmed by email", async () => {
    const userId = await seedUser();
    const attacker = await login("old-password");
    const { authOptions } = await import("@/lib/auth/next-auth");
    const googleSignIn = (email_verified: boolean) =>
      authOptions.callbacks!.signIn!({
        user: { email: "priya@example.com" },
        account: { provider: "google", providerAccountId: "g1" },
        profile: { email_verified },
      } as never);
    const load = () => db.collection("users").findOne({ _id: userId });

    assert.equal(await googleSignIn(false), false);
    assert.ok((await load())?.password, "an unverified Google email changes nothing");

    assert.equal(await googleSignIn(true), true);
    assert.equal((await load())?.password, null);
    assert.equal(await isSignedIn(attacker), false);

    // A password set through the reset email belongs to the owner and stays.
    await db.collection("users").updateOne({ _id: userId }, { $set: { password: "owner-hash" } });
    assert.equal(await googleSignIn(true), true);
    assert.equal((await load())?.password, "owner-hash");
    assert.equal((await load())?.tokenVersion, 1);
  });

  it("stores the token version in the Google session", async () => {
    await seedUser({ tokenVersion: 3 });
    const { authOptions } = await import("@/lib/auth/next-auth");
    const token = await authOptions.callbacks!.jwt!({
      token: { email: "priya@example.com" },
      account: { provider: "google" },
    } as never);
    assert.equal(token.tokenVersion, 3);
  });

  it("login gives the same answer for unknown, Google-only and wrong-password accounts", async () => {
    await seedUser();
    await seedUser({ email: "google@example.com", password: null });
    const { POST } = await import("@/app/api/auth/login/route");
    const answers = await Promise.all(
      ["priya@example.com", "google@example.com", "nobody@example.com"].map(async (email) => {
        const res = await POST(request("/api/auth/login", "POST", { email, password: "wrong" }));
        return `${res.status} ${await res.text()}`;
      })
    );
    assert.equal(new Set(answers).size, 1);
    assert.match(answers[0], /^401 /);
  });
});

import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

let db: Db;

async function listUsers(token: string) {
  const { GET } = await import("@/app/api/v1/admin/users/route");
  const res = await GET(
    new NextRequest("http://localhost:3000/api/v1/admin/users", {
      headers: { cookie: `admin-token=${token}` },
    })
  );
  return res.status;
}

describe("Admin sessions", () => {
  before(async () => {
    db = (await startTestDb()).db;
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("accepts only an existing, active admin with the current token version", async () => {
    const { generateAdminToken } = await import("@/lib/auth");
    const _id = new ObjectId();
    const token = generateAdminToken(_id.toHexString());
    assert.equal(await listUsers(token), 401, "unknown admin");

    await db.collection("admins").insertOne({ _id, email: "a@example.com", status: "active" });
    assert.equal(await listUsers(token), 200);

    await db.collection("admins").updateOne({ _id }, { $set: { status: "inactive" } });
    assert.equal(await listUsers(token), 401, "disabled admin");

    await db.collection("admins").updateOne({ _id }, { $set: { status: "active", tokenVersion: 1 } });
    assert.equal(await listUsers(token), 401, "revoked session");
    assert.equal(await listUsers(generateAdminToken(_id.toHexString(), 1)), 200);
  });

  it("rejects tokens of another type and clears the dead cookie", async () => {
    const { verifyAdminToken } = await import("@/lib/auth");
    const secret = process.env.ADMIN_JWT_SECRET!;
    assert.equal(verifyAdminToken(jwt.sign({ userId: "1", role: "admin" }, secret)), null);
    assert.equal(verifyAdminToken(jwt.sign({ adminId: "1", type: "user" }, secret)), null);

    const { GET } = await import("@/app/api/v1/admin/auth/me/route");
    const res = await GET(
      new NextRequest("http://localhost:3000/api/v1/admin/auth/me", {
        headers: { cookie: "admin-token=dead" },
      })
    );
    assert.equal(res.status, 401);
    assert.match(res.headers.get("set-cookie") ?? "", /admin-token=;/);
  });

  it("limits login attempts, rejects operators and hides why a login failed", async () => {
    const { POST } = await import("@/app/api/v1/admin/auth/login/route");
    const { hashPassword } = await import("@/lib/auth");
    const password = await hashPassword("correct-password");
    await db.collection("admins").insertMany([
      { email: "a@example.com", password, status: "active" },
      { email: "off@example.com", password, status: "inactive" },
    ]);
    const login = (email: unknown, pass: unknown) =>
      POST(
        new NextRequest("http://localhost:3000/api/v1/admin/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password: pass }),
        })
      );

    assert.equal((await login({ $ne: null }, "correct-password")).status, 400);

    const ok = await login("A@example.com", "correct-password");
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get("set-cookie") ?? "", /admin-token=.+Max-Age=28800.*HttpOnly/i);

    const failures = await Promise.all([
      login("a@example.com", "wrong"),
      login("nobody@example.com", "wrong"),
      login("off@example.com", "correct-password"),
    ]);
    for (const res of failures) {
      assert.equal(res.status, 401);
      assert.deepEqual(await res.json(), { error: "Invalid email or password" });
    }

    for (let i = 0; i < 4; i++) await login("a@example.com", "wrong");
    assert.equal((await login("a@example.com", "correct-password")).status, 429);
  });

  it("keeps the admin check in every admin API handler", () => {
    const publicRoutes = ["auth/login", "auth/logout"];
    const roots = ["app/api/v1/admin", "app/api/admin"];
    for (const root of roots) {
      for (const file of fs.readdirSync(root, { recursive: true }) as string[]) {
        if (!file.endsWith("route.ts") || publicRoutes.some((r) => file.startsWith(r))) continue;
        const source = fs.readFileSync(path.join(root, file), "utf8");
        const handlers = source.match(/async function (GET|POST|PUT|PATCH|DELETE|handleUpdate)\(/g) ?? [];
        const checks = source.match(/await requireAdmin\(/g) ?? [];
        assert.equal(checks.length, handlers.length, `${root}/${file}`);
      }
    }
  });
});

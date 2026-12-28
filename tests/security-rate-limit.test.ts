import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function post(url: string, body: unknown, ip: string) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("Shared rate limiting", () => {
  before(async () => {
    await startTestDb();
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("counts concurrent requests exactly and resets after the window", async () => {
    const { checkRateLimit, rateLimits } = await import("@/lib/rate-limit");
    const { getDatabase } = await import("@/lib/mongodb");
    const max = rateLimits.contact.maxRequests;
    const results = await Promise.all(
      Array.from({ length: max + 5 }, () => checkRateLimit("contact", "1.1.1.1"))
    );
    assert.equal(results.filter((r) => r.allowed).length, max);
    assert.equal((await checkRateLimit("contact", "2.2.2.2")).allowed, true);
    assert.equal((await checkRateLimit("promo", "1.1.1.1")).allowed, true);

    const db = await getDatabase();
    await db.collection("rateLimits").updateMany({}, { $set: { resetAt: new Date(Date.now() - 1) } });
    assert.equal((await checkRateLimit("contact", "1.1.1.1")).allowed, true);
  });

  it("ignores a faked X-Forwarded-For value unless Vercel set the header", async () => {
    const { getIdentifier } = await import("@/lib/rate-limit");
    const request = new Request("http://x", { headers: { "x-forwarded-for": "6.6.6.6, 1.2.3.4" } });
    const previous = process.env.VERCEL;
    delete process.env.VERCEL;
    assert.equal(getIdentifier(request), "1.2.3.4");
    process.env.VERCEL = "1";
    assert.equal(getIdentifier(request), "6.6.6.6");
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  });

  it("limits login guesses, registration and promo checks", async () => {
    const login = (await import("@/app/api/auth/login/route")).POST;
    const guess = (ip: string) =>
      login(post("/api/auth/login", { email: "Victim@example.com", password: "wrong" }, ip));
    for (let i = 0; i < 5; i++) assert.equal((await guess("1.1.1.1")).status, 401);
    assert.equal((await guess("1.1.1.1")).status, 429);
    // A different visitor is not locked out by the attacker.
    assert.equal((await guess("2.2.2.2")).status, 401);

    const register = (await import("@/app/api/auth/register/route")).POST;
    const { rateLimits } = await import("@/lib/rate-limit");
    let status = 0;
    for (let i = 0; i <= rateLimits.register.maxRequests; i++) {
      status = (await register(post("/api/auth/register", { name: "x" }, "3.3.3.3"))).status;
    }
    assert.equal(status, 429);

    const promo = (await import("@/app/api/promo-codes/validate/route")).POST;
    for (let i = 0; i <= rateLimits.promo.maxRequests; i++) {
      status = (await promo(post("/api/promo-codes/validate", { code: "X", orderValue: 1 }, "3.3.3.3"))).status;
    }
    assert.equal(status, 429);
  });
});

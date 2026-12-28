import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  startTestDb,
  clearTestDb,
  stopTestDb,
  createBlobMock,
  createRazorpayMock,
} from "./helpers";

describe("Foundation: test harness, mocks, settings fallback & admin logout", () => {
  before(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  it("test harness provides working MongoDB, Blob mock, and Razorpay mock", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    await db.collection("_harness_check").insertOne({ ok: true });
    const doc = await db.collection("_harness_check").findOne({ ok: true });
    assert.equal(doc?.ok, true);

    const blob = createBlobMock();
    const uploaded = await blob.put("test/design.png", Buffer.from("png"), {
      contentType: "image/png",
    });
    assert.match(uploaded.url, /^https:\/\/test\.public\.blob\.vercel-storage\.com\/test\/design\.png$/);
    assert.equal(blob.uploads.length, 1);
    await blob.del(uploaded.url);
    assert.deepEqual(blob.deletes, [uploaded.url]);

    const rzp = createRazorpayMock();
    const order = await rzp.orders.create({ amount: 49900, currency: "INR", receipt: "rcpt_1" });
    assert.equal(order.currency, "INR");
    assert.equal(order.amount, 49900);
    const sig = rzp.signPayment(order.id, "pay_mock_1");
    assert.match(sig, /^[a-f0-9]{64}$/);
  });

  it("GET /api/settings returns clean Indian defaults with zero US placeholders when DB is empty", async () => {
    const { GET } = await import("@/app/api/settings/route");
    const response = await GET();
    assert.equal(response.status, 200);

    const body = (await response.json()) as { settings: Record<string, unknown> };
    const s = body.settings;

    assert.equal(s.storeName, "PrintWibe");
    assert.equal(s.country, "India");
    assert.equal(s.currency, "INR");
    assert.equal(s.supportEmail, "");
    assert.equal(s.phone, "");
    assert.equal(s.address, "");
    assert.equal(s.city, "");
    assert.equal(s.state, "");
    assert.equal(s.postalCode, "");

    const serialized = JSON.stringify(s);
    assert.doesNotMatch(serialized, /San Francisco/i);
    assert.doesNotMatch(serialized, /United States/i);
    assert.doesNotMatch(serialized, /94105/);
    assert.doesNotMatch(serialized, /\+1 \(555\)/);
  });

  it("POST /api/v1/admin/auth/logout clears only admin-token cookie and leaves auth-token untouched", async () => {
    const { POST } = await import("@/app/api/v1/admin/auth/logout/route");
    const response = await POST();
    assert.equal(response.status, 200);

    const setCookies = response.headers.getSetCookie();
    const adminCookie = setCookies.find((c) => c.startsWith("admin-token="));
    assert.ok(adminCookie, "Expected Set-Cookie header clearing admin-token");
    assert.match(adminCookie, /Max-Age=0/i);

    const customerCookie = setCookies.find((c) => c.startsWith("auth-token="));
    assert.equal(customerCookie, undefined, "Must not clear customer auth-token cookie");
  });

  it("admin sidebar logout calls /api/v1/admin/auth/logout and redirects to /v1/admin/login", () => {
    const sidebarPath = path.resolve(
      process.cwd(),
      "components/admin/admin-sidebar.tsx"
    );
    const source = fs.readFileSync(sidebarPath, "utf8");

    assert.match(source, /fetch\(\s*["']\/api\/v1\/admin\/auth\/logout["']/);
    assert.match(source, /window\.location\.href\s*=\s*["']\/v1\/admin\/login["']/);
    assert.doesNotMatch(source, /\/api\/auth\/logout/);
    assert.doesNotMatch(source, /window\.location\.href\s*=\s*["']\/login["']/);
  });

  it("optimized real PrintWibe brand assets exist in public/brand/", () => {
    const brandDir = path.resolve(process.cwd(), "public/brand");
    for (const file of ["logo-emblem.png", "logo-lockup.png", "logo-light.png"]) {
      const fullPath = path.join(brandDir, file);
      assert.ok(fs.existsSync(fullPath), `Missing public/brand/${file}`);
      assert.ok(fs.statSync(fullPath).size > 1000, `Expected non-empty ${file}`);
    }
  });
});

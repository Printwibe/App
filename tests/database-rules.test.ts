import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

let db: Db;

function post(path: string, body: object, cookie = "") {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

describe("Database rules", () => {
  before(async () => {
    db = (await startTestDb()).db;
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("creates one account when the same email signs up several times at once", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const body = { name: "Asha", email: "Asha@example.com", password: "Str0ng!Passw0rd", phone: "" };
    const results = await Promise.all(
      Array.from({ length: 4 }, () => POST(post("/api/auth/register", body)))
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 400, 400, 400]);
    assert.equal(await db.collection("users").countDocuments({ email: "asha@example.com" }), 1);
  });

  it("keeps one cart, with every item, when the first items are added at once", async () => {
    const { POST } = await import("@/app/api/cart/route");
    const { generateToken } = await import("@/lib/auth");
    const userId = new ObjectId();
    await db.collection("users").insertOne({ _id: userId, name: "A", email: "a@example.com", role: "user" });
    const productIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    await db.collection("products").insertMany(
      productIds.map((_id, i) => ({
        _id,
        name: `Mug ${i}`,
        slug: `mug-${i}`,
        category: "mugs",
        basePrice: 100,
        customizationModeOverride: "none",
        isActive: true,
        variants: [{ size: "", color: "", sku: `MUG-${i}`, stock: 5 }],
      }))
    );
    const cookie = `auth-token=${generateToken(userId.toHexString(), "user")}`;
    const results = await Promise.all(
      productIds.map((id, i) =>
        POST(post("/api/cart", { productId: String(id), variant: { sku: `MUG-${i}` }, quantity: 1 }, cookie))
      )
    );
    assert.deepEqual(results.map((r) => r.status), [200, 200, 200]);
    const carts = await db.collection("carts").find({ userId }).toArray();
    assert.equal(carts.length, 1);
    assert.equal(carts[0].items.length, 3);
  });

  it("refuses a second promo code with the same text", async () => {
    const { POST } = await import("@/app/api/admin/promo-codes/route");
    const cookie = `admin-token=${await createTestAdminToken()}`;
    const body = {
      code: "diwali",
      discountType: "fixed",
      discountValue: 50,
      validFrom: "2026-01-01",
      validUntil: "2027-01-01",
    };
    const results = await Promise.all(
      Array.from({ length: 3 }, () => POST(post("/api/admin/promo-codes", body, cookie)))
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400, 400]);
    assert.equal(await db.collection("promoCodes").countDocuments({ code: "DIWALI" }), 1);
  });

  it("creates the other indexes when old duplicates block one rule", async () => {
    const { createIndexes } = await import("@/lib/indexes");
    const other = db.databaseName + "_old";
    const { default: client } = await import("@/lib/mongodb");
    const old = (await client).db(other);
    await old.collection("users").insertMany([{ email: "x@example.com" }, { email: "x@example.com" }]);
    assert.deepEqual(await createIndexes(old), ["users.email"]);
    const names = (await old.collection("products").indexes()).map((index) => index.name);
    assert.ok(names.includes("slug_unique"));
    await old.dropDatabase();
  });
});

import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

const address = {
  type: "home",
  house: "1",
  street: "Main",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001",
  country: "India",
};
const productId = new ObjectId();
let db: Db;
let adminToken: string;

function post(path: string, cookie: string, body: unknown = {}, method = "POST") {
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: { cookie },
    body: JSON.stringify(body),
  });
}

async function seedCustomer(quantity = 1, item: Record<string, unknown> = {}) {
  const { generateToken } = await import("@/lib/auth");
  const userId = new ObjectId();
  await db.collection("users").insertOne({
    _id: userId,
    name: "Customer",
    email: `${userId}@example.com`,
    role: "user",
    addresses: [],
  });
  await db.collection("carts").insertOne({
    userId,
    items: [
      { productId, variant: { size: "M", color: "Navy", sku: "TEE" }, quantity, isCustomized: false, ...item },
    ],
    updatedAt: new Date(),
  });
  return { userId, cookie: `auth-token=${generateToken(String(userId), "user")}` };
}

async function placeCod(cookie: string, extra: Record<string, unknown> = {}) {
  const { POST } = await import("@/app/api/orders/route");
  return POST(
    post("/api/orders", cookie, { paymentMethod: "cod", shippingAddress: address, ...extra })
  );
}

async function stock() {
  return (await db.collection("products").findOne({ _id: productId }))?.variants[0].stock;
}

describe("Checkout security", () => {
  before(async () => {
    db = (await startTestDb()).db;
    adminToken = await createTestAdminToken();
  });
  beforeEach(async () => {
    await clearTestDb();
    await db.collection("products").insertOne({
      _id: productId,
      name: "Tee",
      slug: "tee",
      basePrice: 500,
      customizationPrice: 100,
      allowCustomization: true,
      isActive: true,
      variants: [{ size: "M", color: "Navy", sku: "TEE", stock: 1 }],
    });
  });
  after(stopTestDb);

  it("sells the last item only once", async () => {
    const customers = await Promise.all(Array.from({ length: 5 }, () => seedCustomer()));
    const statuses = await Promise.all(
      customers.map(async ({ cookie }) => (await placeCod(cookie)).status)
    );
    assert.deepEqual(statuses.sort(), [200, 400, 400, 400, 400]);
    assert.equal(await stock(), 0);
    assert.equal(await db.collection("orders").countDocuments(), 1);
  });

  it("counts the same variant in two cart lines together and gives stock back on failure", async () => {
    const { userId, cookie } = await seedCustomer();
    const cart = await db.collection("carts").findOne({ userId });
    await db.collection("carts").updateOne({ userId }, { $push: { items: cart!.items[0] } });
    assert.equal((await placeCod(cookie)).status, 400);
    assert.equal(await stock(), 1);
  });

  it("gives stock back once when customer and admin cancel together", async () => {
    const { cookie } = await seedCustomer();
    const { orderId } = await (await placeCod(cookie)).json();
    assert.equal(await stock(), 0);

    const customer = await import("@/app/api/user/orders/[id]/cancel/route");
    const admin = await import("@/app/api/v1/admin/orders/[id]/route");
    const params = { params: Promise.resolve({ id: orderId }) };
    const adminCookie = `admin-token=${adminToken}`;
    await Promise.all([
      customer.POST(post("/cancel", cookie), params),
      customer.POST(post("/cancel", cookie), params),
      admin.PUT(post("/order", adminCookie, { status: "cancelled" }, "PUT"), params),
    ]);
    assert.equal(await stock(), 1);

    // Reopening and cancelling again must not add stock that was never taken.
    await admin.PUT(post("/order", adminCookie, { status: "confirmed" }, "PUT"), params);
    await admin.PUT(post("/order", adminCookie, { status: "cancelled" }, "PUT"), params);
    assert.equal(await stock(), 1);
  });
});

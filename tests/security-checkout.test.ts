import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import {
  startTestDb,
  clearTestDb,
  stopTestDb,
  createRazorpayMock,
  createTestAdminToken,
  signRazorpayPayment,
} from "./helpers";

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
const razorpay = createRazorpayMock();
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

async function startPayment(cookie: string) {
  const { POST } = await import("@/app/api/payments/razorpay/route");
  const res = await POST(post("/api/payments/razorpay", cookie, { shippingAddress: address }));
  return { status: res.status, razorpayOrderId: (await res.json()).orderId as string };
}

async function finishPayment(cookie: string, razorpayOrderId: string, razorpayPaymentId: string) {
  const { POST } = await import("@/app/api/orders/route");
  const res = await POST(
    post("/api/orders", cookie, {
      paymentMethod: "razorpay",
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature: signRazorpayPayment(razorpayOrderId, razorpayPaymentId),
    })
  );
  return { status: res.status, orderId: (await res.json()).orderId as string };
}

async function webhook(razorpayOrderId: string, paymentId: string, secret = "webhook-secret") {
  const { POST } = await import("@/app/api/webhooks/razorpay/route");
  const body = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: razorpayOrderId } } },
  });
  const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const res = await POST(
    new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: { "x-razorpay-signature": signature },
      body,
    })
  );
  return res.status;
}

async function stock() {
  return (await db.collection("products").findOne({ _id: productId }))?.variants[0].stock;
}

describe("Checkout security", () => {
  before(async () => {
    db = (await startTestDb()).db;
    adminToken = await createTestAdminToken();
    const { setRazorpayClientFactory } = await import("@/lib/checkout");
    setRazorpayClientFactory(() => razorpay);
  });
  beforeEach(async () => {
    await clearTestDb();
    razorpay.reset();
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

  it("uses one payment for one order, with the items that were paid for", async () => {
    const { userId, cookie } = await seedCustomer();
    const { razorpayOrderId } = await startPayment(cookie);
    razorpay.pay("pay_1", razorpayOrderId);

    // Attack: fill the cart with more items after the price was fixed.
    await db
      .collection("carts")
      .updateOne({ userId }, { $set: { "items.0.quantity": 50, updatedAt: new Date(Date.now() + 5) } });
    const first = await finishPayment(cookie, razorpayOrderId, "pay_1");
    assert.equal(first.status, 200);
    const order = await db.collection("orders").findOne({ orderId: first.orderId });
    assert.equal(order?.items[0].quantity, 1);
    assert.equal(order?.paymentStatus, "paid");
    assert.equal(await db.collection("carts").countDocuments({ userId }), 1, "changed cart is kept");

    // Attack: use the same payment again.
    const again = await finishPayment(cookie, razorpayOrderId, "pay_1");
    assert.equal(again.orderId, first.orderId);
    assert.equal(await db.collection("orders").countDocuments(), 1);
    assert.equal(await stock(), 0);
  });

  it("creates one order when the same payment is confirmed in parallel", async () => {
    await db.collection("products").updateOne({ _id: productId }, { $set: { "variants.0.stock": 9 } });
    const { userId, cookie } = await seedCustomer();
    const { razorpayOrderId } = await startPayment(cookie);
    razorpay.pay("pay_1", razorpayOrderId, { status: "authorized" });
    const results = await Promise.all(
      Array.from({ length: 4 }, () => finishPayment(cookie, razorpayOrderId, "pay_1"))
    );
    assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200]);
    assert.equal(new Set(results.map((r) => r.orderId)).size, 1);
    assert.equal(await stock(), 8);
    assert.equal(await db.collection("carts").countDocuments({ userId }), 0);
  });

  it("rejects payments that are foreign, too small, unfinished or for another order", async () => {
    const { cookie } = await seedCustomer();
    const { cookie: stranger } = await seedCustomer();
    const { razorpayOrderId } = await startPayment(cookie);
    razorpay.pay("pay_ok", razorpayOrderId);
    razorpay.pay("pay_small", razorpayOrderId, { amount: 100 });
    razorpay.pay("pay_usd", razorpayOrderId, { currency: "USD" });
    razorpay.pay("pay_failed", razorpayOrderId, { status: "failed" });
    razorpay.pay("pay_other", "order_other", { amount: 1_000_000 });

    assert.equal((await finishPayment(stranger, razorpayOrderId, "pay_ok")).status, 400);
    assert.equal((await finishPayment(cookie, "order_unknown", "pay_ok")).status, 400);
    for (const id of ["pay_small", "pay_usd", "pay_failed", "pay_other"]) {
      assert.equal((await finishPayment(cookie, razorpayOrderId, id)).status, 400, id);
    }
    assert.equal(await db.collection("orders").countDocuments(), 0);
    assert.equal(await stock(), 1);
  });

  it("keeps a paid order that sold out during payment and flags it for the admin", async () => {
    const [a, b] = [await seedCustomer(), await seedCustomer()];
    const { razorpayOrderId } = await startPayment(a.cookie);
    assert.equal((await placeCod(b.cookie)).status, 200);
    razorpay.pay("pay_1", razorpayOrderId);

    const { status, orderId } = await finishPayment(a.cookie, razorpayOrderId, "pay_1");
    assert.equal(status, 200);
    const order = await db.collection("orders").findOne({ orderId });
    assert.equal(order?.orderStatus, "pending");
    assert.match(order?.attention, /not enough stock/i);
    assert.equal(await stock(), 0);

    const { cookie: late } = await seedCustomer();
    assert.equal((await startPayment(late)).status, 400, "no payment for sold out items");
  });

  it("webhook saves the paid order when the browser never comes back", async () => {
    const { userId, cookie } = await seedCustomer();
    const { razorpayOrderId } = await startPayment(cookie);
    razorpay.pay("pay_1", razorpayOrderId);

    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    assert.equal(await webhook(razorpayOrderId, "pay_1"), 503);
    process.env.RAZORPAY_WEBHOOK_SECRET = "webhook-secret";
    assert.equal(await webhook(razorpayOrderId, "pay_1", "forged"), 401);
    assert.equal(await db.collection("orders").countDocuments(), 0);

    assert.equal(await webhook(razorpayOrderId, "pay_1"), 200);
    const order = await db.collection("orders").findOne({ userId });
    assert.equal(order?.paymentStatus, "paid");
    assert.equal(order?.shippingAddress.city, "Pune");

    // Razorpay sends events more than once, and the browser may still come back.
    assert.equal(await webhook(razorpayOrderId, "pay_1"), 200);
    const late = await finishPayment(cookie, razorpayOrderId, "pay_1");
    assert.equal(late.orderId, order?.orderId);
    assert.equal(await db.collection("orders").countDocuments(), 1);

    // Unknown payments are accepted (no endless retries), but Razorpay errors are retried.
    assert.equal(await webhook("order_unknown", "pay_x"), 200);
    const { cookie: second } = await seedCustomer(1);
    await db.collection("products").updateOne({ _id: productId }, { $set: { "variants.0.stock": 1 } });
    const next = await startPayment(second);
    assert.equal(await webhook(next.razorpayOrderId, "pay_unreachable"), 500);
  });

  it("admin can confirm a flagged order only after restocking", async () => {
    const [a, b] = [await seedCustomer(), await seedCustomer()];
    const { razorpayOrderId } = await startPayment(a.cookie);
    await placeCod(b.cookie);
    razorpay.pay("pay_1", razorpayOrderId);
    const { orderId } = await finishPayment(a.cookie, razorpayOrderId, "pay_1");

    const { PUT } = await import("@/app/api/v1/admin/orders/[id]/route");
    const confirm = async () =>
      (
        await PUT(
          post("/order", `admin-token=${adminToken}`, { status: "confirmed" }, "PUT"),
          { params: Promise.resolve({ id: orderId }) }
        )
      ).status;
    assert.equal(await confirm(), 409);
    await db.collection("products").updateOne({ _id: productId }, { $set: { "variants.0.stock": 3 } });
    assert.equal(await confirm(), 200);
    assert.equal(await stock(), 2);
    assert.equal((await db.collection("orders").findOne({ orderId }))?.attention, undefined);
  });

  it("always charges the print fee when artwork is attached", async () => {
    const { userId, cookie } = await seedCustomer();
    const files = "https://test.public.blob.vercel-storage.com/designs";
    const artwork = {
      buyPlain: true, // attack: "plain" item with a design attached
      notes: "Print this please",
      uploads: [
        { url: `${files}/${userId}/a.png`, filename: "a.png", contentType: "image/png", size: 1 },
      ],
      surprise: { $where: "1" },
    };
    const { POST } = await import("@/app/api/cart/route");
    const update = await import("@/app/api/cart/update-customization/route");
    const loadCart = () => db.collection("carts").findOne({ userId });

    const res = await POST(
      post("/api/cart", cookie, {
        productId: String(productId),
        variant: { sku: "TEE" },
        quantity: 1,
        isCustomized: false,
        buyPlain: true,
        customizationData: artwork,
      })
    );
    assert.equal(res.status, 200);
    const added = (await loadCart())!.items[1];
    assert.equal(added.isCustomized, true);
    assert.equal(added.customizationFee, 100);
    assert.equal(added.customizationData.surprise, undefined);

    // Attack: add a plain item first and attach the design afterwards.
    const put = (itemIndex: number, customizationData: unknown) =>
      update.PUT(post("/api/cart/update-customization", cookie, { itemIndex, customizationData }, "PUT"));
    assert.equal((await put(0, artwork)).status, 200);
    assert.equal((await loadCart())!.items[0].customizationFee, 100);
    assert.equal((await put(0, { buyPlain: true, notes: "hi" })).status, 200);
    assert.equal((await loadCart())!.items[0].customizationFee, 0);
    assert.equal((await put(9, artwork)).status, 404);
    const stolen = { ...artwork, uploads: [{ ...artwork.uploads[0], url: `${files}/other/a.png` }] };
    assert.equal((await put(0, stolen)).status, 400, "another customer's file");

    // Old carts that already hold such an item are corrected at checkout.
    await db.collection("carts").updateOne(
      { userId },
      { $set: { items: [{ ...added, isCustomized: false, buyPlain: true, customizationFee: 0, customizationData: artwork }] } }
    );
    const { orderId } = await (await placeCod(cookie)).json();
    const order = await db.collection("orders").findOne({ orderId });
    assert.equal(order?.total, 600);
    assert.equal(order?.items[0].isCustomized, true);
  });

  it("picks another order number when one is already taken", async (t) => {
    const numbers = [7, 7, 7, 8];
    t.mock.method(crypto, "randomInt", () => numbers.shift());
    await db.collection("products").updateOne({ _id: productId }, { $set: { "variants.0.stock": 5 } });
    const ids = [];
    for (let i = 0; i < 2; i++) {
      const { cookie } = await seedCustomer();
      ids.push((await (await placeCod(cookie)).json()).orderId);
    }
    assert.match(ids[0], /^PW-\d{4}-00000007$/);
    assert.match(ids[1], /^PW-\d{4}-00000008$/);
    assert.equal(await stock(), 3);
  });
});

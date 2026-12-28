import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import {
  startTestDb,
  clearTestDb,
  stopTestDb,
  createRazorpayMock,
  signRazorpayPayment,
} from "./helpers";

const TEST_RAZORPAY_SECRET = "rzp_test_checkout_secret_987654";

function makeJsonRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.token) {
    headers.set("cookie", `auth-token=${options.token}`);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Hardened cart, GST-inclusive checkout & payment verification (ticket #22)", () => {
  let userId: ObjectId;
  let userToken: string;
  let productId: ObjectId;
  let legacyProductId: ObjectId;
  const rzpMock = createRazorpayMock();

  before(async () => {
    process.env.RAZORPAY_KEY_SECRET = TEST_RAZORPAY_SECRET;
    process.env.RAZORPAY_KEY_ID = "rzp_test_key_id";
    await startTestDb();
    const { generateToken } = await import("@/lib/auth");
    userId = new ObjectId();
    userToken = generateToken(userId.toHexString(), "user");
    const { setRazorpayClientFactory } = await import("@/lib/checkout");
    setRazorpayClientFactory(() => rzpMock as never);
  });

  beforeEach(async () => {
    await clearTestDb();
    rzpMock.reset();
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("users").insertOne({
      _id: userId,
      name: "Ananya Sharma",
      email: "ananya@example.com",
      password: null,
      role: "user",
      addresses: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("settings").insertOne({
      storeName: "PrintWibe",
      currency: "INR",
      shippingCost: 79,
      freeShippingThreshold: 1000,
      taxRate: 18, // Must be IGNORED because listed INR prices are GST-inclusive
    });

    await db.collection("paymentSettings").insertOne({
      razorpay: { enabled: true },
      cod: { enabled: true },
      manualPayments: {
        upi: { enabled: true, upiId: "legacy@upi" },
        qrCode: { enabled: true, qrCodeUrl: "https://example.com/qr.png" },
      },
      updatedAt: new Date(),
    });

    const catInsert = await db.collection("categories").insertOne({
      name: "T-Shirts & Hoodies",
      slug: "t-shirts-hoodies",
      customizationMode: "live_preview",
      customizationOptional: true,
      defaultCustomizationPrice: 120,
      attributes: [],
      sortOrder: 1,
      isFeatured: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const inserted = await db.collection("products").insertOne({
      name: "Classic Cotton Tee",
      slug: "classic-cotton-tee",
      description: "Combed cotton tee",
      categoryId: catInsert.insertedId,
      category: "t-shirts-hoodies",
      basePrice: 500,
      customizationPrice: 120,
      allowCustomization: true,
      isActive: true,
      images: ["https://example.com/tee.png"],
      variants: [
        {
          attributes: { size: "M", color: "Navy" },
          size: "M",
          color: "Navy",
          stock: 10,
          sku: "TEE-M-NVY",
        },
        {
          attributes: { size: "L", color: "Navy" },
          size: "L",
          color: "Navy",
          priceOverride: 600,
          stock: 5,
          sku: "TEE-L-NVY",
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    productId = inserted.insertedId;

    const legacyInsert = await db.collection("products").insertOne({
      name: "Legacy Ceramic Mug",
      slug: "legacy-ceramic-mug",
      description: "Old mug without sku match on historical cart item",
      category: "mugs",
      basePrice: 300,
      customizationPrice: 50,
      allowCustomization: true,
      isActive: true,
      images: ["https://example.com/mug.png"],
      variants: [
        {
          size: "11oz",
          color: "White",
          stock: 8,
          sku: "",
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    legacyProductId = legacyInsert.insertedId;
  });

  after(async () => {
    const { setRazorpayClientFactory } = await import("@/lib/checkout");
    setRazorpayClientFactory(null);
    await stopTestDb();
  });

  it("ignores tampered client unitPrice, customizationFee, discount, and Razorpay amount; computes GST-inclusive totals from MongoDB", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    // Cart intentionally contains tampered prices
    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "https://example.com/tee.png",
          variant: { size: "L", color: "Navy", sku: "TEE-L-NVY" },
          quantity: 1,
          isCustomized: true,
          unitPrice: 1, // tampered
          customizationFee: 0, // tampered
        },
      ],
      updatedAt: new Date(),
    });

    const razorpayRoute = await import("@/app/api/payments/razorpay/route");
    const rzpRes = await razorpayRoute.POST(
      makeJsonRequest("http://localhost:3000/api/payments/razorpay", {
        method: "POST",
        token: userToken,
        body: {
          amount: 1, // tampered
          shippingAddress: {
            house: "12A",
            street: "MG Road",
            city: "Pune",
            state: "Maharashtra",
            postalCode: "411001",
          },
        },
      })
    );
    assert.equal(rzpRes.status, 200);
    const rzpData = await rzpRes.json();

    // L variant priceOverride = 600, customization = 120 => subtotal = 720
    // Below freeShippingThreshold (1000) => shipping = 79
    // GST-inclusive => tax = 0 => total = 799 => 79900 paise
    assert.equal(rzpData.amount, 79900);
    assert.equal(rzpMock.createdOrders[0]?.amount, 79900);

    const ordersRoute = await import("@/app/api/orders/route");
    const orderRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "cod",
          unitPrice: 1,
          customizationFee: 0,
          discount: 500, // tampered without valid promo
          shippingAddress: {
            type: "home",
            house: "12A",
            street: "MG Road",
            city: "Pune",
            state: "Maharashtra",
            postalCode: "411001",
            country: "India",
          },
        },
      })
    );
    assert.equal(orderRes.status, 200);
    const orderBody = await orderRes.json();

    const saved = await db.collection("orders").findOne({ orderId: orderBody.orderId });
    assert.ok(saved);
    assert.equal(saved.subtotal, 720);
    assert.equal(saved.shipping, 79);
    assert.equal(saved.discount, 0);
    assert.equal(saved.tax ?? 0, 0);
    assert.equal(saved.total, 799);
    assert.equal(saved.items[0].unitPrice, 600);
    assert.equal(saved.items[0].customizationFee, 120);
  });

  it("evaluates freeShippingThreshold on post-discount subtotal including customization fees", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const { calculateServerOrderTotals } = await import("@/lib/checkout");
    const db = await getDatabase();

    await db.collection("promoCodes").insertOne({
      code: "SAVE100",
      description: "Flat ₹100 off",
      discountType: "fixed",
      discountValue: 100,
      minOrderValue: 500,
      validFrom: new Date(Date.now() - 86_400_000),
      validUntil: new Date(Date.now() + 86_400_000),
      usageLimit: 10,
      usedCount: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 2 x (base 500 + custom 120) = 1240 -> >= 1000 => free shipping (0)
    const aboveNoPromo = await calculateServerOrderTotals(db, [
      {
        productId,
        name: "Classic Cotton Tee",
        slug: "classic-cotton-tee",
        image: "",
        variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
        quantity: 2,
        isCustomized: true,
        unitPrice: 500,
        customizationFee: 120,
      },
    ]);
    assert.equal(aboveNoPromo.subtotal, 1240);
    assert.equal(aboveNoPromo.shipping, 0);
    assert.equal(aboveNoPromo.total, 1240);

    // 1 x (base 500 + custom 120) + 1 x base 400? Use 1x L (600+120=720) + 1x mug (300+50=350) = 1070
    // With SAVE100 => post-discount = 970 < 1000 => shipping = 79!
    const belowAfterDiscount = await calculateServerOrderTotals(
      db,
      [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "L", color: "Navy", sku: "TEE-L-NVY" },
          quantity: 1,
          isCustomized: true,
          unitPrice: 600,
          customizationFee: 120,
        },
        {
          productId: legacyProductId,
          name: "Legacy Ceramic Mug",
          slug: "legacy-ceramic-mug",
          image: "",
          variant: { size: "11oz", color: "White" },
          quantity: 1,
          isCustomized: true,
          unitPrice: 300,
          customizationFee: 50,
        },
      ],
      "SAVE100"
    );
    assert.equal(belowAfterDiscount.subtotal, 1070);
    assert.equal(belowAfterDiscount.discount, 100);
    assert.equal(belowAfterDiscount.postDiscountSubtotal, 970);
    assert.equal(belowAfterDiscount.shipping, 79);
    assert.equal(belowAfterDiscount.total, 1049);
    assert.equal(belowAfterDiscount.tax, 0);
  });

  it("rejects invalid Razorpay signature with 400 and marks order paid only on valid HMAC signature", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: false,
          unitPrice: 500,
          customizationFee: 0,
        },
      ],
      updatedAt: new Date(),
    });

    const ordersRoute = await import("@/app/api/orders/route");
    const address = {
      type: "home",
      house: "22",
      street: "FC Road",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411004",
      country: "India",
    };

    const razorpayRoute = await import("@/app/api/payments/razorpay/route");
    const startRes = await razorpayRoute.POST(
      makeJsonRequest("http://localhost:3000/api/payments/razorpay", {
        method: "POST",
        token: userToken,
        body: { shippingAddress: address },
      })
    );
    assert.equal(startRes.status, 200);
    rzpMock.pay("pay_mock_1", "order_mock_1");

    const badRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "razorpay",
          razorpayOrderId: "order_mock_1",
          razorpayPaymentId: "pay_mock_1",
          razorpaySignature: "invalid_signature_hex",
          shippingAddress: address,
        },
      })
    );
    assert.equal(badRes.status, 400);
    assert.equal(await db.collection("orders").countDocuments({}), 0);

    const validSignature = signRazorpayPayment(
      "order_mock_1",
      "pay_mock_1",
      TEST_RAZORPAY_SECRET
    );
    const okRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "razorpay",
          razorpayOrderId: "order_mock_1",
          razorpayPaymentId: "pay_mock_1",
          razorpaySignature: validSignature,
          shippingAddress: address,
        },
      })
    );
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    const order = await db.collection("orders").findOne({ orderId: data.orderId });
    assert.equal(order?.paymentStatus, "paid");
    assert.equal(order?.razorpayPaymentId, "pay_mock_1");
  });

  it("enforces promo code usageLimit and increments usedCount atomically", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("promoCodes").insertOne({
      code: "ONCE50",
      description: "Single use ₹50 off",
      discountType: "fixed",
      discountValue: 50,
      minOrderValue: 200,
      validFrom: new Date(Date.now() - 86_400_000),
      validUntil: new Date(Date.now() + 86_400_000),
      usageLimit: 1,
      usedCount: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: false,
          unitPrice: 500,
          customizationFee: 0,
        },
      ],
      updatedAt: new Date(),
    });

    const ordersRoute = await import("@/app/api/orders/route");
    const address = {
      type: "home",
      house: "5",
      street: "Baner Road",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411045",
      country: "India",
    };

    const firstRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "cod",
          promoCode: "once50",
          shippingAddress: address,
        },
      })
    );
    assert.equal(firstRes.status, 200);
    const promoAfter = await db.collection("promoCodes").findOne({ code: "ONCE50" });
    assert.equal(promoAfter?.usedCount, 1);

    // Add item back and try reusing the exhausted promo code
    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: false,
          unitPrice: 500,
          customizationFee: 0,
        },
      ],
      updatedAt: new Date(),
    });

    const secondRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "cod",
          promoCode: "ONCE50",
          shippingAddress: address,
        },
      })
    );
    assert.equal(secondRes.status, 400);
  });

  it("rejects manual_upi and manual_qr order creation and hides them from public payment-settings", async () => {
    const paymentSettingsRoute = await import("@/app/api/payment-settings/route");
    const psRes = await paymentSettingsRoute.GET();
    const psData = await psRes.json();
    assert.equal(psData.razorpay.enabled, true);
    assert.equal(psData.cod.enabled, true);
    assert.equal(psData.manualPayments, undefined);

    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: false,
          unitPrice: 500,
          customizationFee: 0,
        },
      ],
      updatedAt: new Date(),
    });

    const ordersRoute = await import("@/app/api/orders/route");
    for (const method of ["manual_upi", "manual_qr"]) {
      const res = await ordersRoute.POST(
        makeJsonRequest("http://localhost:3000/api/orders", {
          method: "POST",
          token: userToken,
          body: {
            paymentMethod: method,
            shippingAddress: {
              type: "home",
              house: "1",
              street: "Main",
              city: "Pune",
              state: "Maharashtra",
              postalCode: "411001",
              country: "India",
            },
          },
        })
      );
      assert.equal(res.status, 400);
    }
  });

  it("deducts stock on order creation and restores on cancellation by sku and legacy { size, color }", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("carts").insertOne({
      userId,
      items: [
        {
          productId,
          name: "Classic Cotton Tee",
          slug: "classic-cotton-tee",
          image: "",
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 2,
          isCustomized: false,
          unitPrice: 500,
          customizationFee: 0,
        },
        {
          productId: legacyProductId,
          name: "Legacy Ceramic Mug",
          slug: "legacy-ceramic-mug",
          image: "",
          variant: { size: "11oz", color: "White" },
          quantity: 3,
          isCustomized: false,
          unitPrice: 300,
          customizationFee: 0,
        },
      ],
      updatedAt: new Date(),
    });

    const ordersRoute = await import("@/app/api/orders/route");
    const orderRes = await ordersRoute.POST(
      makeJsonRequest("http://localhost:3000/api/orders", {
        method: "POST",
        token: userToken,
        body: {
          paymentMethod: "cod",
          shippingAddress: {
            type: "home",
            house: "1",
            street: "Main",
            city: "Pune",
            state: "Maharashtra",
            postalCode: "411001",
            country: "India",
          },
        },
      })
    );
    assert.equal(orderRes.status, 200);
    const { orderId } = await orderRes.json();

    const teeAfterOrder = await db.collection("products").findOne({ _id: productId });
    const mugAfterOrder = await db.collection("products").findOne({ _id: legacyProductId });
    assert.equal(teeAfterOrder?.variants[0].stock, 8);
    assert.equal(mugAfterOrder?.variants[0].stock, 5);

    const cancelRoute = await import("@/app/api/user/orders/[id]/cancel/route");
    const cancelRes = await cancelRoute.POST(
      makeJsonRequest(`http://localhost:3000/api/user/orders/${orderId}/cancel`, {
        method: "POST",
        token: userToken,
      }),
      { params: Promise.resolve({ id: orderId }) }
    );
    assert.equal(cancelRes.status, 200);

    const teeAfterCancel = await db.collection("products").findOne({ _id: productId });
    const mugAfterCancel = await db.collection("products").findOne({ _id: legacyProductId });
    assert.equal(teeAfterCancel?.variants[0].stock, 10);
    assert.equal(mugAfterCancel?.variants[0].stock, 8);
  });

  it("rolls back promo code usedCount via releasePromoCodeUsage and never drops below 0", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const { claimPromoCodeUsage, releasePromoCodeUsage } = await import("@/lib/checkout");
    const db = await getDatabase();

    await db.collection("promoCodes").insertOne({
      code: "ROLLBACK1",
      description: "Rollback test promo",
      discountType: "fixed",
      discountValue: 50,
      minOrderValue: 100,
      validFrom: new Date(Date.now() - 86_400_000),
      validUntil: new Date(Date.now() + 86_400_000),
      usageLimit: 1,
      usedCount: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    assert.equal(await claimPromoCodeUsage(db, "ROLLBACK1"), true);
    assert.equal((await db.collection("promoCodes").findOne({ code: "ROLLBACK1" }))?.usedCount, 1);

    assert.equal(await releasePromoCodeUsage(db, "ROLLBACK1"), true);
    assert.equal((await db.collection("promoCodes").findOne({ code: "ROLLBACK1" }))?.usedCount, 0);

    // Guarded so usedCount never drops below 0
    assert.equal(await releasePromoCodeUsage(db, "ROLLBACK1"), false);
    assert.equal((await db.collection("promoCodes").findOne({ code: "ROLLBACK1" }))?.usedCount, 0);
  });
});

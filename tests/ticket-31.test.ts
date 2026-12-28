import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

function makeRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    adminToken?: string;
    authToken?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  const cookies: string[] = [];
  if (options.adminToken) cookies.push(`admin-token=${options.adminToken}`);
  if (options.authToken) cookies.push(`auth-token=${options.authToken}`);
  if (cookies.length > 0) {
    headers.set("cookie", cookies.join("; "));
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Admin order operations, SKU cancel restore, invoice & courier tracking (ticket #31)", () => {
  let adminToken: string;

  before(async () => {
    await startTestDb();
    adminToken = await createTestAdminToken();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  describe("SKU-based admin order cancellation stock restoration", () => {
    it("restores dynamic-attribute variant stock by matching SKU and falls back to size/color only for legacy variants", async () => {
      const { getDatabase } = await import("@/lib/mongodb");
      const { PUT } = await import("@/app/api/v1/admin/orders/[id]/route");
      const db = await getDatabase();

      const dynamicProductId = new ObjectId();
      await db.collection("products").insertOne({
        _id: dynamicProductId,
        name: "Custom Bamboo Lamp",
        slug: "custom-bamboo-lamp",
        isActive: true,
        variants: [
          {
            sku: "LAMP-WARM-SM",
            size: "",
            color: "",
            attributes: { finish: "Warm", height: "Small" },
            stock: 4,
          },
          {
            sku: "LAMP-COOL-LG",
            size: "",
            color: "",
            attributes: { finish: "Cool", height: "Large" },
            stock: 10,
          },
        ],
      });

      const legacyProductId = new ObjectId();
      await db.collection("products").insertOne({
        _id: legacyProductId,
        name: "Legacy Tee",
        slug: "legacy-tee",
        isActive: true,
        variants: [
          {
            size: "M",
            color: "Black",
            stock: 7,
          },
          {
            size: "L",
            color: "White",
            stock: 5,
          },
        ],
      });

      const orderDocId = new ObjectId();
      await db.collection("orders").insertOne({
        _id: orderDocId,
        orderId: "PW-CANCEL-SKU-1",
        userId: new ObjectId(),
        items: [
          {
            productId: dynamicProductId,
            name: "Custom Bamboo Lamp",
            // Intentionally blank size/color (dynamic-attribute variant)
            variant: {
              sku: "LAMP-COOL-LG",
              size: "",
              color: "",
              attributes: { finish: "Cool", height: "Large" },
            },
            quantity: 3,
            unitPrice: 899,
            itemTotal: 2697,
          },
          {
            productId: legacyProductId,
            name: "Legacy Tee",
            // Legacy variant with no SKU
            variant: {
              size: "M",
              color: "Black",
            },
            quantity: 2,
            unitPrice: 499,
            itemTotal: 998,
          },
        ],
        orderStatus: "confirmed",
        paymentStatus: "paid",
        total: 3695,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${orderDocId.toHexString()}`,
          {
            method: "PUT",
            adminToken,
            body: { status: "cancelled" },
          }
        ),
        { params: Promise.resolve({ id: orderDocId.toHexString() }) }
      );
      assert.equal(res.status, 200);

      const dynamicProduct = await db
        .collection("products")
        .findOne({ _id: dynamicProductId });
      assert.ok(dynamicProduct);
      const warmSm = dynamicProduct.variants.find(
        (v: { sku?: string }) => v.sku === "LAMP-WARM-SM"
      );
      const coolLg = dynamicProduct.variants.find(
        (v: { sku?: string }) => v.sku === "LAMP-COOL-LG"
      );
      assert.equal(warmSm.stock, 4, "Wrong dynamic variant must NOT be incremented");
      assert.equal(coolLg.stock, 13, "Matching SKU variant must be restored by qty 3");

      const legacyProduct = await db
        .collection("products")
        .findOne({ _id: legacyProductId });
      assert.ok(legacyProduct);
      const mBlack = legacyProduct.variants.find(
        (v: { size: string; color: string }) => v.size === "M" && v.color === "Black"
      );
      assert.equal(mBlack.stock, 9, "Legacy variant without SKU must fall back to size/color");
    });

    it("restores stock only once when status=cancelled and paymentStatus=failed are sent together", async () => {
      const { getDatabase } = await import("@/lib/mongodb");
      const { PUT } = await import("@/app/api/v1/admin/orders/[id]/route");
      const db = await getDatabase();

      const productId = new ObjectId();
      await db.collection("products").insertOne({
        _id: productId,
        name: "Ceramic Mug",
        slug: "ceramic-mug",
        isActive: true,
        variants: [
          { sku: "MUG-WHT-11", size: "", color: "", stock: 5 },
        ],
      });

      const orderDocId = new ObjectId();
      await db.collection("orders").insertOne({
        _id: orderDocId,
        orderId: "PW-CANCEL-ONCE-1",
        userId: new ObjectId(),
        items: [
          {
            productId,
            name: "Ceramic Mug",
            variant: { sku: "MUG-WHT-11", size: "", color: "" },
            quantity: 2,
            unitPrice: 299,
            itemTotal: 598,
          },
        ],
        orderStatus: "confirmed",
        paymentStatus: "pending",
        total: 598,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${orderDocId.toHexString()}`,
          {
            method: "PUT",
            adminToken,
            body: { status: "cancelled", paymentStatus: "failed" },
          }
        ),
        { params: Promise.resolve({ id: orderDocId.toHexString() }) }
      );
      assert.equal(res.status, 200);

      const product = await db.collection("products").findOne({ _id: productId });
      assert.ok(product);
      assert.equal(product.variants[0].stock, 7, "Stock must be restored once (5 + 2 = 7), not doubled");
    });
  });

  describe("GET /api/v1/admin/orders/[id]/invoice", () => {
    it("rejects unauthenticated requests and customer-only cookies with 401", async () => {
      const { generateToken } = await import("@/lib/auth");
      const { GET } = await import(
        "@/app/api/v1/admin/orders/[id]/invoice/route"
      );

      const unauthRes = await GET(
        makeRequest(
          "http://localhost:3000/api/v1/admin/orders/PW-INV-1/invoice"
        ),
        { params: Promise.resolve({ id: "PW-INV-1" }) }
      );
      assert.equal(unauthRes.status, 401);

      const customerToken = generateToken(new ObjectId().toHexString(), "user");
      const customerRes = await GET(
        makeRequest(
          "http://localhost:3000/api/v1/admin/orders/PW-INV-1/invoice",
          { authToken: customerToken }
        ),
        { params: Promise.resolve({ id: "PW-INV-1" }) }
      );
      assert.equal(customerRes.status, 401);
    });

    it("returns 404 for unknown order and 200 HTML invoice for valid admin", async () => {
      const { getDatabase } = await import("@/lib/mongodb");
      const { GET } = await import(
        "@/app/api/v1/admin/orders/[id]/invoice/route"
      );
      const db = await getDatabase();

      const missingRes = await GET(
        makeRequest(
          "http://localhost:3000/api/v1/admin/orders/PW-DOES-NOT-EXIST/invoice",
          { adminToken }
        ),
        { params: Promise.resolve({ id: "PW-DOES-NOT-EXIST" }) }
      );
      assert.equal(missingRes.status, 404);

      const userId = new ObjectId();
      await db.collection("users").insertOne({
        _id: userId,
        name: "Asha Kulkarni",
        email: "asha@example.com",
        phone: "+91 9876543210",
      });

      await db.collection("orders").insertOne({
        orderId: "PW-INV-100",
        userId,
        items: [
          {
            productId: new ObjectId(),
            name: "Canvas Tote",
            variant: { size: "Standard", color: "Natural", sku: "TOTE-NAT" },
            quantity: 2,
            isCustomized: true,
            unitPrice: 350,
            customizationFee: 50,
            itemTotal: 800,
          },
        ],
        shippingAddress: {
          type: "home",
          house: "14B",
          street: "FC Road",
          city: "Pune",
          state: "Maharashtra",
          postalCode: "411004",
          country: "India",
        },
        paymentMethod: "razorpay",
        paymentStatus: "paid",
        orderStatus: "confirmed",
        subtotal: 800,
        shipping: 50,
        discount: 0,
        total: 850,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const okRes = await GET(
        makeRequest(
          "http://localhost:3000/api/v1/admin/orders/PW-INV-100/invoice",
          { adminToken }
        ),
        { params: Promise.resolve({ id: "PW-INV-100" }) }
      );
      assert.equal(okRes.status, 200);
      assert.match(okRes.headers.get("content-type") || "", /^text\/html/);
      const html = await okRes.text();
      assert.match(html, /PW-INV-100/);
      assert.match(html, /Asha Kulkarni/);
      assert.match(html, /Canvas Tote/);
    });
  });

  describe("Courier tracking persistence & shipping email", () => {
    it("persists, updates, validates, and clears courier tracking details on an order", async () => {
      const { getDatabase } = await import("@/lib/mongodb");
      const { generateToken } = await import("@/lib/auth");
      const { PUT } = await import("@/app/api/v1/admin/orders/[id]/route");
      const { GET: getCustomerOrder } = await import(
        "@/app/api/user/orders/[id]/route"
      );
      const db = await getDatabase();

      const customerId = new ObjectId();
      const customerToken = generateToken(customerId.toHexString(), "user");
      await db.collection("users").insertOne({ _id: customerId, name: "Customer", status: "active" });
      const orderDocId = new ObjectId();
      await db.collection("orders").insertOne({
        _id: orderDocId,
        orderId: "PW-TRK-101",
        userId: customerId,
        items: [],
        orderStatus: "processing",
        paymentStatus: "paid",
        total: 1200,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Reject non-http(s) tracking URLs
      const badUrlRes = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${orderDocId.toHexString()}`,
          {
            method: "PUT",
            adminToken,
            body: {
              tracking: {
                courierName: "Delhivery",
                trackingUrl: "javascript:alert(1)",
              },
            },
          }
        ),
        { params: Promise.resolve({ id: orderDocId.toHexString() }) }
      );
      assert.equal(badUrlRes.status, 400);

      // Save tracking details + transition to shipped
      const saveRes = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${orderDocId.toHexString()}`,
          {
            method: "PUT",
            adminToken,
            body: {
              status: "shipped",
              tracking: {
                courierName: "  Delhivery  ",
                trackingNumber: "  DLV987654321 ",
                trackingUrl: "https://www.delhivery.com/track/package/DLV987654321",
              },
            },
          }
        ),
        { params: Promise.resolve({ id: orderDocId.toHexString() }) }
      );
      assert.equal(saveRes.status, 200);
      const saved = await saveRes.json();
      assert.equal(saved.order.orderStatus, "shipped");
      assert.equal(saved.order.tracking.courierName, "Delhivery");
      assert.equal(saved.order.tracking.trackingNumber, "DLV987654321");
      assert.equal(
        saved.order.tracking.trackingUrl,
        "https://www.delhivery.com/track/package/DLV987654321"
      );

      // Customer order detail endpoint returns tracking details
      const customerRes = await getCustomerOrder(
        makeRequest("http://localhost:3000/api/user/orders/PW-TRK-101", {
          authToken: customerToken,
        }),
        { params: Promise.resolve({ id: "PW-TRK-101" }) }
      );
      assert.equal(customerRes.status, 200);
      const customerOrder = await customerRes.json();
      assert.equal(customerOrder.tracking.courierName, "Delhivery");
      assert.equal(customerOrder.tracking.trackingNumber, "DLV987654321");

      // Edit only tracking number; preserve courier name & URL
      const editRes = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/PW-TRK-101`,
          {
            method: "PUT",
            adminToken,
            body: {
              tracking: { trackingNumber: "BD111222333" },
            },
          }
        ),
        { params: Promise.resolve({ id: "PW-TRK-101" }) }
      );
      assert.equal(editRes.status, 200);
      const edited = await editRes.json();
      assert.equal(edited.order.tracking.courierName, "Delhivery");
      assert.equal(edited.order.tracking.trackingNumber, "BD111222333");

      // Clear all tracking fields
      const clearRes = await PUT(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${orderDocId.toHexString()}`,
          {
            method: "PUT",
            adminToken,
            body: {
              tracking: { courierName: "", trackingNumber: "", trackingUrl: "" },
            },
          }
        ),
        { params: Promise.resolve({ id: orderDocId.toHexString() }) }
      );
      assert.equal(clearRes.status, 200);
      const cleared = await clearRes.json();
      assert.equal(cleared.order.tracking, undefined);
    });

    it("includes courier and tracking details in shipping notification email HTML when present", async () => {
      const { buildOrderShippedEmailHtml } = await import("@/lib/email");

      const withTracking = buildOrderShippedEmailHtml({
        orderNumber: "PW-SHIP-1",
        customerEmail: "buyer@example.com",
        customerName: "Rohan",
        courierName: "Blue Dart",
        trackingNumber: "BD123456",
        trackingUrl: "https://bluedart.com/track/BD123456",
      });
      assert.match(withTracking, /PW-SHIP-1/);
      assert.match(withTracking, /Blue Dart/);
      assert.match(withTracking, /BD123456/);
      assert.match(withTracking, /https:\/\/bluedart\.com\/track\/BD123456/);
      assert.match(withTracking, /Track Shipment/);

      const withoutTracking = buildOrderShippedEmailHtml({
        orderNumber: "PW-SHIP-2",
        customerEmail: "buyer@example.com",
        customerName: "Rohan",
      });
      assert.match(withoutTracking, /PW-SHIP-2/);
      assert.doesNotMatch(withoutTracking, /Tracking Details/);
    });
  });
});

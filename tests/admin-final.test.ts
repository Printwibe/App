import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function makeRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    adminToken?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.adminToken) {
    headers.set("cookie", `admin-token=${options.adminToken}`);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Admin Overview, Settings, Legal Pages & Promo Codes (ticket #24)", () => {
  let adminToken: string;

  before(async () => {
    await startTestDb();
    const { generateAdminToken } = await import("@/lib/auth");
    adminToken = generateAdminToken(new ObjectId().toHexString());
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  describe("GET /api/v1/admin/overview", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const { GET } = await import("@/app/api/v1/admin/overview/route");
      const res = await GET(makeRequest("http://localhost:3000/api/v1/admin/overview"));
      assert.equal(res.status, 401);
    });

    it("returns accurate live counts honoring settings.lowStockThreshold", async () => {
      const { getDatabase } = await import("@/lib/mongodb");
      const db = await getDatabase();

      // Set custom lowStockThreshold = 3
      await db.collection("settings").insertOne({
        storeName: "PrintWibe",
        adminEmail: "admin@printwibe.com",
        supportEmail: "support@printwibe.com",
        country: "India",
        currency: "INR",
        lowStockThreshold: 3,
      });

      // Seed products: 2 active (3 variants <= 3, 1 variant > 3), 1 inactive (1 variant <= 3)
      await db.collection("products").insertMany([
        {
          name: "Tee",
          slug: "tee",
          isActive: true,
          variants: [
            { size: "S", color: "Black", stock: 2, sku: "TEE-S" },
            { size: "M", color: "Black", stock: 3, sku: "TEE-M" },
            { size: "L", color: "Black", stock: 10, sku: "TEE-L" },
          ],
        },
        {
          name: "Mug",
          slug: "mug",
          isActive: true,
          variants: [{ size: "11oz", color: "White", stock: 0, sku: "MUG-W" }],
        },
        {
          name: "Hidden Bottle",
          slug: "hidden-bottle",
          isActive: false,
          variants: [{ size: "750ml", color: "Silver", stock: 1, sku: "BOT-1" }],
        },
      ]);

      // Seed orders: 2 pending (legacy new), 2 confirmed (new), 2 delivered
      const now = Date.now();
      await db.collection("orders").insertMany(
        Array.from({ length: 6 }, (_, i) => ({
          orderId: `ORD-${i + 1}`,
          orderStatus: i < 2 ? "pending" : i < 4 ? "confirmed" : "delivered",
          total: 500 + i * 100,
          createdAt: new Date(now - i * 60_000),
          userId: new ObjectId(),
        }))
      );

      // Seed bulk inquiries: 3 new, 1 closed
      await db.collection("bulkInquiries").insertMany([
        ...Array.from({ length: 3 }, (_, i) => ({
          name: `Buyer ${i + 1}`,
          phone: `999999990${i}`,
          quantity: 50 + i * 10,
          status: "new",
          createdAt: new Date(now - i * 60_000),
        })),
        {
          name: "Buyer 4",
          phone: "9999999904",
          quantity: 100,
          status: "quoted",
          createdAt: new Date(now - 240_000),
        },
        {
          name: "Buyer 5",
          phone: "9999999905",
          quantity: 200,
          status: "closed",
          createdAt: new Date(now - 300_000),
        },
        {
          name: "Buyer 6",
          phone: "9999999906",
          quantity: 150,
          status: "contacted",
          createdAt: new Date(now - 360_000),
        },
      ]);

      const { GET } = await import("@/app/api/v1/admin/overview/route");
      const res = await GET(
        makeRequest("http://localhost:3000/api/v1/admin/overview", { adminToken })
      );
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.equal(data.counts.newOrders, 4);
      assert.equal(data.counts.pendingBulkInquiries, 3);
      assert.equal(data.counts.lowStockVariants, 3);
      assert.equal(data.counts.activeProducts, 2);
      assert.equal(data.lowStockThreshold, 3);
      assert.equal(data.recentOrders.length, 5);
      assert.equal(data.recentInquiries.length, 5);
    });
  });

  describe("PUT /api/v1/admin/settings & GET /api/settings", () => {
    it("allows partial saves with blank phone/whatsappNumber/address and persists storefront fields", async () => {
      const { PUT } = await import("@/app/api/v1/admin/settings/route");
      const { GET: getPublicSettings } = await import("@/app/api/settings/route");

      const putRes = await PUT(
        makeRequest("http://localhost:3000/api/v1/admin/settings", {
          method: "PUT",
          adminToken,
          body: {
            storeName: "PrintWibe India",
            adminEmail: "owner@printwibe.in",
            supportEmail: "hello@printwibe.in",
            phone: "",
            whatsappNumber: "",
            address: "",
            city: "",
            state: "",
            postalCode: "",
            country: "India",
            currency: "INR",
            shippingCost: 79,
            freeShippingThreshold: 999,
            lowStockThreshold: 7,
            announcementBar: {
              enabled: true,
              text: "Festive Bulk Discounts Live!",
            },
            hero: {
              headline: "Print Your Brand Fast",
              subcopy: "Custom tees, mugs, and corporate kits shipped across India.",
              primaryCta: "Browse Catalog",
              secondaryCta: "Get Bulk Quote",
              imageUrl: "https://example.com/hero.jpg",
            },
            faqs: [
              {
                question: "Minimum bulk order?",
                answer: "Starts at 25 units for discounted pricing.",
              },
            ],
          },
        })
      );

      assert.equal(putRes.status, 200);

      // Verify raw Mongo doc does NOT write duplicate legacy policies/paymentMethods
      const { getDatabase } = await import("@/lib/mongodb");
      const db = await getDatabase();
      const rawDoc = await db.collection("settings").findOne({});
      assert.ok(rawDoc);
      assert.equal(rawDoc.policies, undefined);
      assert.equal(rawDoc.paymentMethods, undefined);
      assert.equal(rawDoc.lowStockThreshold, 7);

      // Verify public GET /api/settings reflects updates immediately
      const publicRes = await getPublicSettings();
      assert.equal(publicRes.status, 200);
      const { settings } = await publicRes.json();
      assert.equal(settings.storeName, "PrintWibe India");
      assert.equal(settings.shippingCost, 79);
      assert.equal(settings.freeShippingThreshold, 999);
      assert.equal(settings.announcementBar.text, "Festive Bulk Discounts Live!");
      assert.equal(settings.hero.headline, "Print Your Brand Fast");
      assert.equal(settings.faqs.length, 1);
      assert.equal(settings.faqs[0].question, "Minimum bulk order?");
    });
  });

  describe("Legal Pages API (terms, privacy, shipping, returns)", () => {
    it("allows admin save and public read for all 4 legal page types", async () => {
      const { POST: adminSave } = await import("@/app/api/v1/admin/legal-pages/route");
      const { GET: publicGet } = await import("@/app/api/legal-pages/route");

      const types = ["terms", "privacy", "shipping", "returns"] as const;
      for (const type of types) {
        const saveRes = await adminSave(
          makeRequest("http://localhost:3000/api/v1/admin/legal-pages", {
            method: "POST",
            adminToken,
            body: {
              type,
              title: `${type.toUpperCase()} Title`,
              content: `<p>Content for ${type}</p>`,
            },
          })
        );
        assert.equal(saveRes.status, 201, `Failed saving ${type}`);

        const pubRes = await publicGet(
          makeRequest(`http://localhost:3000/api/legal-pages?type=${type}`)
        );
        assert.equal(pubRes.status, 200, `Failed reading ${type}`);
        const pubData = await pubRes.json();
        assert.equal(pubData.legalPage.type, type);
        assert.equal(pubData.legalPage.title, `${type.toUpperCase()} Title`);
      }

      const invalidRes = await publicGet(
        makeRequest("http://localhost:3000/api/legal-pages?type=invalid")
      );
      assert.equal(invalidRes.status, 400);
    });
  });

  describe("Promo Codes admin auth consistency", () => {
    it("rejects unauthenticated requests with 401 on both /api/admin/promo-codes and /api/v1/admin/promo-codes", async () => {
      const legacyRoute = await import("@/app/api/admin/promo-codes/route");
      const v1Route = await import("@/app/api/v1/admin/promo-codes/route");
      const legacyIdRoute = await import("@/app/api/admin/promo-codes/[id]/route");
      const v1IdRoute = await import("@/app/api/v1/admin/promo-codes/[id]/route");
      const dummyId = new ObjectId().toHexString();

      const res1 = await legacyRoute.GET(
        makeRequest("http://localhost:3000/api/admin/promo-codes")
      );
      assert.equal(res1.status, 401);

      const res2 = await v1Route.GET(
        makeRequest("http://localhost:3000/api/v1/admin/promo-codes")
      );
      assert.equal(res2.status, 401);

      const res3 = await legacyIdRoute.DELETE(
        makeRequest(`http://localhost:3000/api/admin/promo-codes/${dummyId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: dummyId }) }
      );
      assert.equal(res3.status, 401);

      const res4 = await v1IdRoute.DELETE(
        makeRequest(`http://localhost:3000/api/v1/admin/promo-codes/${dummyId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: dummyId }) }
      );
      assert.equal(res4.status, 401);
    });

    it("allows authenticated admin to create and list promo codes via /api/v1/admin/promo-codes", async () => {
      const v1Route = await import("@/app/api/v1/admin/promo-codes/route");
      const createRes = await v1Route.POST(
        makeRequest("http://localhost:3000/api/v1/admin/promo-codes", {
          method: "POST",
          adminToken,
          body: {
            code: "WELCOME10",
            description: "10% off first order",
            discountType: "percentage",
            discountValue: 10,
            minOrderValue: 500,
            maxDiscount: 200,
            validFrom: "2026-01-01",
            validUntil: "2027-12-31",
            usageLimit: 100,
            isActive: true,
          },
        })
      );
      assert.equal(createRes.status, 200);

      const listRes = await v1Route.GET(
        makeRequest("http://localhost:3000/api/v1/admin/promo-codes", { adminToken })
      );
      assert.equal(listRes.status, 200);
      const codes = await listRes.json();
      assert.equal(codes.length, 1);
      assert.equal(codes[0].code, "WELCOME10");
    });
  });
});

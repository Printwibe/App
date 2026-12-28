import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function readSource(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
}

/** All source files of one screen, joined together. */
function readFolder(relPath: string): string {
  return fs
    .readdirSync(path.resolve(process.cwd(), relPath))
    .map((file) => readSource(path.join(relPath, file)))
    .join("\n");
}

describe("Ticket #30: Cart shipping parity, PDP badge, customizer edit flow & shell fixes", () => {
  before(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  it("extractShippingConfig parses nested GET /api/settings payload and matches server order totals", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const { calculateServerOrderTotals } = await import("@/lib/checkout");
    const storefront = await import("@/lib/storefront");
    const { GET: getSettings } = await import("@/app/api/settings/route");

    const db = await getDatabase();
    await db.collection("settings").insertOne({
      storeName: "PrintWibe",
      shippingCost: 99,
      freeShippingThreshold: 1499,
    });

    const catId = new ObjectId();
    await db.collection("categories").insertOne({
      _id: catId,
      name: "Mugs",
      slug: "mugs",
      customizationMode: "none",
      customizationOptional: false,
      defaultCustomizationPrice: 0,
      attributes: [],
      previewTemplates: [],
      sortOrder: 0,
      isFeatured: false,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const productId = new ObjectId();
    await db.collection("products").insertOne({
      _id: productId,
      name: "Plain Mug",
      slug: "plain-mug",
      description: "Mug",
      category: "mugs",
      categoryId: catId,
      basePrice: 500,
      customizationPrice: 0,
      images: [],
      variants: [{ size: "11oz", color: "White", sku: "MUG-W-11", stock: 10 }],
      allowCustomization: false,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const settingsRes = await getSettings();
    assert.equal(settingsRes.status, 200);
    const settingsPayload = await settingsRes.json();

    assert.equal(typeof storefront.extractShippingConfig, "function");
    const cfg = storefront.extractShippingConfig(settingsPayload);
    assert.equal(cfg.shippingCost, 99);
    assert.equal(cfg.freeShippingThreshold, 1499);

    const serverTotals = await calculateServerOrderTotals(db, [
      {
        productId,
        name: "Plain Mug",
        slug: "plain-mug",
        image: "",
        variant: { size: "11oz", color: "White", sku: "MUG-W-11" },
        quantity: 2,
        isCustomized: false,
        unitPrice: 500,
        customizationFee: 0,
      },
    ]);
    assert.equal(serverTotals.subtotal, 1000);
    assert.equal(serverTotals.shipping, cfg.shippingCost);
    assert.equal(serverTotals.total, 1099);

    const cartUi = readSource("components/storefront/cart-client.tsx");
    const checkoutUi = readFolder("components/storefront/checkout");
    assert.match(cartUi, /extractShippingConfig/);
    assert.match(checkoutUi, /extractShippingConfig/);
  });

  it("PDP direct Add to Cart dispatches cart-updated and header uses singular/plural item label", () => {
    const pdpUi = readSource("components/storefront/product-detail-client.tsx");
    assert.match(pdpUi, /window\.dispatchEvent\(new Event\("cart-updated"\)\)/);

    const headerUi = readSource("components/storefront/site-header.tsx");
    assert.match(headerUi, /cartCount === 1 \? "item" : "items"/);
  });

  it("checkout handles Razorpay payment.failed events and renders inline checkout errors", () => {
    const checkoutUi = readFolder("components/storefront/checkout");
    assert.match(checkoutUi, /payment\.failed/);
    assert.match(checkoutUi, /checkoutError/);
  });

  it("cart links customized items to customizer ?editIndex= and customizer restores saved state", () => {
    const cartUi = readSource("components/storefront/cart-client.tsx");
    assert.match(cartUi, /editIndex=/);
    assert.match(cartUi, /Edit customization/i);

    const customizePage = readSource("app/products/[slug]/customize/page.tsx");
    assert.match(customizePage, /initialCustomization/);

    const customizerUi = readFolder("components/storefront/customizer");
    assert.match(customizerUi, /initialCustomization/);
    assert.match(customizerUi, /window\.dispatchEvent\(new Event\("cart-updated"\)\)/);
  });

  it("live-preview customizer handles missing back mockup explicitly instead of showing front image", () => {
    const customizerUi = readFolder("components/storefront/customizer");
    assert.match(customizerUi, /No .*mockup image/i);
    assert.doesNotMatch(
      customizerUi,
      /src=\{activeView\.mockupUrl \|\| product\.images\[0\]\}/
    );
  });

  it("seeds bamboo-gifts-lampshades with customizationOptional: true", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const { DEFAULT_CATEGORIES, seedDefaultCategories } = await import("@/lib/categories");

    const bambooDef = DEFAULT_CATEGORIES.find((c) => c.slug === "bamboo-gifts-lampshades");
    assert.ok(bambooDef, "bamboo-gifts-lampshades must exist in DEFAULT_CATEGORIES");
    assert.equal(bambooDef.customizationOptional, true);

    const db = await getDatabase();
    await seedDefaultCategories(db);
    const seeded = await db
      .collection("categories")
      .findOne({ slug: "bamboo-gifts-lampshades" });
    assert.equal(seeded?.customizationOptional, true);
  });

  it("WhatsAppFloat fetches public settings when whatsappNumber prop is omitted", () => {
    const waUi = readSource("components/storefront/whatsapp-float.tsx");
    assert.match(waUi, /\/api\/settings/);
    assert.match(waUi, /whatsappNumber\s*!==?\s*undefined/);
  });

  it("GET /api/auth/me returns 200 { authenticated: false, user: null } when logged out and header avoids anonymous /api/cart", async () => {
    const { GET: meGET } = await import("@/app/api/auth/me/route");
    const anonRes = await meGET(
      new NextRequest("http://localhost:3000/api/auth/me", { method: "GET" })
    );
    assert.equal(anonRes.status, 200);
    const anonBody = await anonRes.json();
    assert.equal(anonBody.authenticated, false);
    assert.equal(anonBody.user, null);

    // Authenticated active user still receives user info
    const { getDatabase } = await import("@/lib/mongodb");
    const { generateToken } = await import("@/lib/auth");
    const db = await getDatabase();
    const userId = new ObjectId();
    await db.collection("users").insertOne({
      _id: userId,
      name: "Meera Nair",
      email: "meera@example.com",
      role: "user",
      status: "active",
      addresses: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const token = generateToken(userId.toString(), "user");
    const authRes = await meGET(
      new NextRequest("http://localhost:3000/api/auth/me", {
        method: "GET",
        headers: { cookie: `auth-token=${token}` },
      })
    );
    assert.equal(authRes.status, 200);
    const authBody = await authRes.json();
    assert.equal(authBody.authenticated, true);
    assert.equal(authBody.user?.email, "meera@example.com");

    // Header only fetches /api/cart when authenticated
    const headerUi = readSource("components/storefront/site-header.tsx");
    assert.match(headerUi, /data\?\.user/);
  });
});

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { readFileSync } from "node:fs";
import path from "node:path";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function makeAdminRequest(
  url: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): NextRequest {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.token) {
    headers.set("cookie", `admin-token=${options.token}`);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Storefront shell, settings defaults & dynamic catalog filters (#20)", () => {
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

  it("GET /api/settings returns dynamic Indian storefront defaults with zero US placeholders", async () => {
    const settingsRoute = await import("@/app/api/settings/route");
    const res = await settingsRoute.GET();
    assert.equal(res.status, 200);

    const json = await res.json();
    const s = json.settings;
    const serialized = JSON.stringify(s);

    assert.equal(s.storeName, "PrintWibe");
    assert.equal(s.country, "India");
    assert.equal(s.currency, "INR");
    assert.equal(s.whatsappNumber, "");
    assert.equal(s.phone, "");
    assert.equal(s.address, "");

    assert.equal(s.announcementBar?.enabled, true);
    assert.ok(typeof s.announcementBar?.text === "string" && s.announcementBar.text.includes("All-India"));

    assert.ok(typeof s.hero?.headline === "string" && s.hero.headline.length > 0);
    assert.ok(typeof s.hero?.subcopy === "string" && s.hero.subcopy.length > 0);
    assert.ok(typeof s.hero?.primaryCta === "string" && s.hero.primaryCta.length > 0);
    assert.ok(typeof s.hero?.secondaryCta === "string" && s.hero.secondaryCta.length > 0);

    assert.ok(Array.isArray(s.faqs) && s.faqs.length >= 3);
    for (const faq of s.faqs) {
      assert.ok(faq.question && faq.answer);
    }

    assert.ok(!serialized.includes("San Francisco"));
    assert.ok(!serialized.includes("94105"));
    assert.ok(!serialized.includes("555"));
    assert.ok(!serialized.includes("United States"));
  });

  it("GET /api/settings merges DB settings overrides cleanly with defaults", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    await db.collection("settings").insertOne({
      storeName: "PrintWibe Studio",
      supportEmail: "hello@printwibe.in",
      phone: "+91 98765 00000",
      whatsappNumber: "+919876500000",
      country: "India",
      currency: "INR",
      announcementBar: { enabled: false, text: "Custom notice" },
      hero: {
        headline: "Custom Headline",
        subcopy: "Custom Subcopy",
        primaryCta: "Explore",
        secondaryCta: "Get Quote",
      },
    });

    const settingsRoute = await import("@/app/api/settings/route");
    const res = await settingsRoute.GET();
    const { settings } = await res.json();

    assert.equal(settings.storeName, "PrintWibe Studio");
    assert.equal(settings.whatsappNumber, "+919876500000");
    assert.equal(settings.announcementBar.enabled, false);
    assert.equal(settings.announcementBar.text, "Custom notice");
    assert.equal(settings.hero.headline, "Custom Headline");
    assert.ok(Array.isArray(settings.faqs) && settings.faqs.length >= 3);
  });

  it("filters products accurately by selected category filterable attributes, mode, price, and sort", async () => {
    const catRoute = await import("@/app/api/v1/admin/categories/route");
    const prodAdminRoute = await import("@/app/api/v1/admin/products/route");
    const prodPublicRoute = await import("@/app/api/products/route");

    const tshirtCatRes = await catRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: {
          name: "T-Shirts",
          customizationMode: "live_preview",
          attributes: [
            { key: "gsm", label: "GSM", type: "select", options: ["180", "240"], role: "spec", filterable: true, required: false },
            { key: "size", label: "Size", type: "select", options: ["M", "L"], role: "variant", filterable: true, required: false },
          ],
        },
      })
    );
    assert.equal(tshirtCatRes.status, 201);
    const { category: tshirtCat } = await tshirtCatRes.json();

    const mugCatRes = await catRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Mugs",
          customizationMode: "upload_notes",
          attributes: [
            { key: "capacity", label: "Capacity", type: "select", options: ["11oz", "15oz"], role: "variant", filterable: true, required: false },
          ],
        },
      })
    );
    assert.equal(mugCatRes.status, 201);
    const { category: mugCat } = await mugCatRes.json();

    await prodAdminRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Classic Tee 180",
          categoryId: tshirtCat._id,
          description: "Light cotton tee",
          basePrice: 299,
          images: ["/white-t-shirt-on-hanger-minimal.jpg"],
          attributes: { gsm: "180" },
          variants: [{ attributes: { size: "M" }, size: "M", color: "", stock: 10 }],
          isActive: true,
        },
      })
    );

    await prodAdminRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Heavy Tee 240",
          categoryId: tshirtCat._id,
          description: "Heavyweight cotton tee",
          basePrice: 499,
          images: ["/black-t-shirt-on-hanger-minimal.jpg"],
          attributes: { gsm: "240" },
          variants: [{ attributes: { size: "L" }, size: "L", color: "", stock: 8 }],
          isActive: true,
        },
      })
    );

    await prodAdminRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Ceramic Mug 11oz",
          categoryId: mugCat._id,
          description: "Daily mug",
          basePrice: 199,
          images: ["/white-ceramic-coffee-mug-product-mockup.jpg"],
          variants: [{ attributes: { capacity: "11oz" }, size: "", color: "", stock: 20 }],
          isActive: true,
        },
      })
    );

    const gsmFilterRes = await prodPublicRoute.GET(
      new NextRequest(`http://localhost:3000/api/products?category=${tshirtCat.slug}&attr.gsm=240`)
    );
    const gsmData = await gsmFilterRes.json();
    assert.equal(gsmData.products.length, 1);
    assert.equal(gsmData.products[0].name, "Heavy Tee 240");

    const capFilterRes = await prodPublicRoute.GET(
      new NextRequest(`http://localhost:3000/api/products?category=${mugCat.slug}&attr.capacity=11oz`)
    );
    const capData = await capFilterRes.json();
    assert.equal(capData.products.length, 1);
    assert.equal(capData.products[0].name, "Ceramic Mug 11oz");

    const modeRes = await prodPublicRoute.GET(
      new NextRequest("http://localhost:3000/api/products?customizationMode=upload_notes")
    );
    const modeData = await modeRes.json();
    assert.equal(modeData.products.length, 1);
    assert.equal(modeData.products[0].name, "Ceramic Mug 11oz");

    const priceRes = await prodPublicRoute.GET(
      new NextRequest("http://localhost:3000/api/products?minPrice=250&maxPrice=400&sort=price_asc")
    );
    const priceData = await priceRes.json();
    assert.equal(priceData.products.length, 1);
    assert.equal(priceData.products[0].name, "Classic Tee 180");
  });

  it("storefront components and homepage adhere to brand, honesty, and accessibility contracts", () => {
    const root = process.cwd();
    const filesToCheck = [
      "app/page.tsx",
      "components/storefront/site-header.tsx",
      "components/storefront/site-footer.tsx",
      "components/storefront/whatsapp-float.tsx",
      "components/storefront/product-card.tsx",
      "components/storefront/catalog-client.tsx",
    ];

    const contents = filesToCheck.map((rel) => ({
      rel,
      text: readFileSync(path.join(root, rel), "utf8"),
    }));

    const combined = contents.map((c) => c.text).join("\n");

    // Uses real brand emblem
    assert.ok(
      combined.includes("/brand/logo-emblem.png"),
      "Expected real /brand/logo-emblem.png asset in storefront shell"
    );

    // Uses WCAG-AA blue token #0369a1 for links/prices on white
    assert.ok(
      combined.includes("#0369a1"),
      "Expected WCAG-AA #0369a1 token in storefront components"
    );

    // WhatsApp float must be gated on configured whatsappNumber
    const waFile = contents.find((c) => c.rel.endsWith("whatsapp-float.tsx"))!.text;
    assert.ok(
      waFile.includes("whatsappNumber") && waFile.includes("return null"),
      "WhatsAppFloat must return null when whatsappNumber is unconfigured"
    );

    // Zero fake reviews, star ratings, counts, or US placeholders
    const forbiddenPatterns = [
      /San Francisco/i,
      /94105/,
      /555-?123/i,
      /10,000\+/,
      /4\.9\s*\/\s*5/,
      /happy customers/i,
      /verified buyer/i,
      /United States/i,
    ];
    for (const pattern of forbiddenPatterns) {
      assert.ok(
        !pattern.test(combined),
        `Found forbidden fabricated/placeholder pattern ${pattern} in storefront files`
      );
    }
  });
});

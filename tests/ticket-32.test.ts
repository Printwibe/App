import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function makeAdminRequest(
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
    headers.set("cookie", `admin-token=${options.token}`);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Ticket #32: Admin catalog, storefront controls & owner-friendly UX", () => {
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

  it("allows saving live_preview category views with optional empty mockupUrl via PATCH", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const catId = new ObjectId();
    await db.collection("categories").insertOne({
      _id: catId,
      name: "T-Shirts & Hoodies",
      slug: "t-shirts-hoodies",
      description: "Custom tees",
      imageUrl: "",
      customizationMode: "live_preview",
      customizationOptional: false,
      defaultCustomizationPrice: 0,
      previewTemplates: [],
      attributes: [],
      sortOrder: 0,
      isFeatured: false,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const { PATCH } = await import("@/app/api/v1/admin/categories/[id]/route");
    const res = await PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${catId.toHexString()}`, {
        method: "PATCH",
        token: adminToken,
        body: {
          isFeatured: true,
          previewTemplates: [
            {
              id: "front",
              label: "Front",
              mockupUrl: "",
              printArea: { x: 25, y: 20, width: 50, height: 50 },
            },
          ],
        },
      }),
      { params: Promise.resolve({ id: catId.toHexString() }) }
    );

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.category.isFeatured, true);
    assert.equal(data.category.previewTemplates.length, 1);
    assert.equal(data.category.previewTemplates[0].label, "Front");
    assert.equal(data.category.previewTemplates[0].mockupUrl, "");
  });

  it("GET /api/v1/admin/products returns configured settings.lowStockThreshold", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const { GET } = await import("@/app/api/v1/admin/products/route");

    // Default when no settings doc exists
    const defaultRes = await GET(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        token: adminToken,
      })
    );
    assert.equal(defaultRes.status, 200);
    const defaultData = await defaultRes.json();
    assert.equal(defaultData.lowStockThreshold, 5);

    // Custom threshold saved in settings
    await db.collection("settings").insertOne({
      storeName: "PrintWibe",
      lowStockThreshold: 12,
      currency: "INR",
      shippingCost: 0,
      country: "India",
      adminEmail: "",
      supportEmail: "",
    });

    const customRes = await GET(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        token: adminToken,
      })
    );
    assert.equal(customRes.status, 200);
    const customData = await customRes.json();
    assert.equal(customData.lowStockThreshold, 12);
  });

  it("storefront featured category toggle uses PATCH instead of PUT", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/v1/admin/storefront/page.tsx"),
      "utf8"
    );
    const fnStart = src.indexOf("const toggleCategoryFeatured");
    assert.ok(fnStart !== -1, "toggleCategoryFeatured function must exist");
    const fnSlice = src.slice(fnStart, fnStart + 600);
    assert.ok(fnSlice.includes('method: "PATCH"'), "toggleCategoryFeatured must use PATCH");
    assert.ok(!fnSlice.includes('method: "PUT"'), "toggleCategoryFeatured must not use PUT");
  });

  it("admin products page honors lowStockThreshold from API instead of hardcoded 5", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/v1/admin/products/page.tsx"),
      "utf8"
    );
    assert.ok(src.includes("lowStockThreshold"), "products page must use lowStockThreshold");
    assert.ok(!src.includes("const LOW_STOCK_THRESHOLD = 5"), "hardcoded LOW_STOCK_THRESHOLD must be removed");
  });

  it("empty categories view removes developer seed-script jargon", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/v1/admin/categories/page.tsx"),
      "utf8"
    );
    assert.ok(!src.toLowerCase().includes("seed script"), "empty categories copy must not mention seed script");
  });

  it("legal pages editor replaces raw-HTML jargon and login page uses PrintWibe branding", () => {
    const settingsSrc = fs.readFileSync(
      path.join(process.cwd(), "app/v1/admin/settings/page.tsx"),
      "utf8"
    );
    assert.ok(!settingsSrc.includes("Content (HTML supported)"), "legal editor must not show raw HTML label");
    assert.ok(!settingsSrc.includes("<h2>Section heading</h2>"), "legal editor must not show raw HTML tag placeholder");

    const loginSrc = fs.readFileSync(
      path.join(process.cwd(), "app/v1/admin/login/page.tsx"),
      "utf8"
    );
    assert.ok(!loginSrc.includes("bg-gradient-to-br"), "login page must not use legacy gradient background");
    assert.ok(loginSrc.includes("/brand/logo-emblem.png"), "login page must display PrintWibe emblem");
    assert.ok(!loginSrc.includes("admin@printwibe.com"), "login page must not use .com legacy placeholder");
  });
});

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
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

async function createTestCategory(
  token: string,
  body: Record<string, unknown>
): Promise<{ _id: string; slug: string; name: string }> {
  const catRoute = await import("@/app/api/v1/admin/categories/route");
  const res = await catRoute.POST(
    makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
      method: "POST",
      token,
      body,
    })
  );
  assert.equal(res.status, 201);
  const data = (await res.json()) as { category: { _id: string; slug: string; name: string } };
  return data.category;
}

describe("Dynamic Products, Variant SKU Matrix & Admin Products API", () => {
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

  it("rejects unauthenticated requests to admin product routes with 401", async () => {
    const fakeId = new ObjectId().toHexString();
    const listRoute = await import("@/app/api/v1/admin/products/route");
    const detailRoute = await import("@/app/api/v1/admin/products/[id]/route");
    const dupRoute = await import("@/app/api/v1/admin/products/[id]/duplicate/route");

    const r1 = await listRoute.GET(makeAdminRequest("http://localhost:3000/api/v1/admin/products"));
    assert.equal(r1.status, 401);

    const r2 = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        body: { name: "Test" },
      })
    );
    assert.equal(r2.status, 401);

    const r3 = await detailRoute.GET(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${fakeId}`),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(r3.status, 401);

    const r4 = await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${fakeId}`, {
        method: "PATCH",
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(r4.status, 401);

    const r5 = await dupRoute.POST(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${fakeId}/duplicate`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(r5.status, 401);
  });

  it("creates products under a custom category with dynamic specs, customFields, variants, auto SKUs, and derived allowCustomization", async () => {
    const cat = await createTestCategory(adminToken, {
      name: "Phone Cases",
      customizationMode: "live_preview",
      customizationOptional: true,
      defaultCustomizationPrice: 79,
      previewTemplates: [
        {
          id: "back",
          label: "Back",
          mockupUrl: "https://example.com/phone-back.png",
          printArea: { x: 20, y: 15, width: 60, height: 70 },
        },
      ],
      attributes: [
        {
          label: "Phone Model",
          type: "select",
          options: ["iPhone 15", "Galaxy S24"],
          role: "variant",
          filterable: true,
          required: true,
        },
        {
          label: "Color",
          type: "color",
          options: ["Black:#111827", "Navy:#0F2744"],
          role: "variant",
          filterable: true,
          required: true,
        },
        {
          label: "Material",
          type: "text",
          role: "spec",
          filterable: true,
          required: false,
        },
      ],
    });

    const listRoute = await import("@/app/api/v1/admin/products/route");
    const detailRoute = await import("@/app/api/v1/admin/products/[id]/route");

    // 1) Product inheriting category mode (live_preview -> allowCustomization: true)
    const res1 = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Matte Impact Case",
          description: "Durable custom case",
          categoryId: cat._id,
          basePrice: 399,
          compareAtPrice: 599,
          customizationPrice: 49,
          isFeatured: true,
          isActive: true,
          images: ["https://example.com/case-1.png"],
          attributes: { material: "Silicone" },
          customFields: [{ label: "MagSafe", value: "Compatible" }],
          variants: [
            { attributes: { "phone-model": "iPhone 15", color: "Black:#111827" }, stock: 12 },
            {
              attributes: { "phone-model": "Galaxy S24", color: "Navy:#0F2744" },
              stock: 3,
              priceOverride: 449,
            },
          ],
        },
      })
    );
    assert.equal(res1.status, 201);
    const created1 = (await res1.json()) as {
      productId: string;
      product: {
        slug: string;
        category: string;
        categoryId: string;
        allowCustomization: boolean;
        compareAtPrice: number;
        isFeatured: boolean;
        attributes: Record<string, string | number>;
        customFields: Array<{ label: string; value: string }>;
        variants: Array<{
          sku: string;
          color: string;
          size: string;
          stock: number;
          priceOverride?: number;
          attributes?: Record<string, string>;
        }>;
      };
    };

    assert.equal(created1.product.slug, "matte-impact-case");
    assert.equal(created1.product.category, "phone-cases");
    assert.equal(created1.product.allowCustomization, true);
    assert.equal(created1.product.compareAtPrice, 599);
    assert.equal(created1.product.isFeatured, true);
    assert.deepEqual(created1.product.customFields, [{ label: "MagSafe", value: "Compatible" }]);
    assert.equal(created1.product.variants.length, 2);
    assert.ok(created1.product.variants[0].sku.length > 0);
    assert.ok(created1.product.variants[1].sku.length > 0);
    assert.notEqual(created1.product.variants[0].sku, created1.product.variants[1].sku);
    assert.equal(created1.product.variants[0].color, "Black");
    assert.equal(created1.product.variants[1].color, "Navy");
    assert.equal(created1.product.variants[1].priceOverride, 449);

    // 2) Product overriding mode to "none" -> allowCustomization derived as false even if body sends true
    const res2 = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Plain Clear Case",
          categoryId: cat._id,
          basePrice: 249,
          customizationModeOverride: "none",
          allowCustomization: true,
          variants: [{ attributes: { "phone-model": "iPhone 15" }, stock: 20 }],
        },
      })
    );
    assert.equal(res2.status, 201);
    const created2 = (await res2.json()) as {
      productId: string;
      product: { allowCustomization: boolean; customizationModeOverride: string };
    };
    assert.equal(created2.product.customizationModeOverride, "none");
    assert.equal(created2.product.allowCustomization, false);

    // 3) PATCH clearing override restores category default (allowCustomization -> true)
    const patchRes = await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${created2.productId}`, {
        method: "PATCH",
        token: adminToken,
        body: { customizationModeOverride: null },
      }),
      { params: Promise.resolve({ id: created2.productId }) }
    );
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as {
      resolvedCustomizationMode: string;
      product: { allowCustomization: boolean };
    };
    assert.equal(patched.resolvedCustomizationMode, "live_preview");
    assert.equal(patched.product.allowCustomization, true);
  });

  it("enforces variant SKU uniqueness within a product and across products with clear 409 errors", async () => {
    const cat = await createTestCategory(adminToken, { name: "Mugs" });
    const listRoute = await import("@/app/api/v1/admin/products/route");

    // Duplicate SKU within the same product
    const intraRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Ceramic Mug",
          categoryId: cat._id,
          basePrice: 299,
          variants: [
            { attributes: { capacity: "11oz" }, stock: 10, sku: "MUG-BLK-11" },
            { attributes: { capacity: "14oz" }, stock: 5, sku: "mug-blk-11" },
          ],
        },
      })
    );
    assert.equal(intraRes.status, 409);
    const intraBody = (await intraRes.json()) as { error: string };
    assert.match(intraBody.error, /duplicate sku/i);

    // Create valid first product
    const firstRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "First Mug",
          categoryId: cat._id,
          basePrice: 299,
          variants: [{ attributes: { capacity: "11oz" }, stock: 10, sku: "MUG-UNIQ-01" }],
        },
      })
    );
    assert.equal(firstRes.status, 201);

    // Attempt to reuse SKU on a second product
    const crossRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Second Mug",
          categoryId: cat._id,
          basePrice: 349,
          variants: [{ attributes: { capacity: "11oz" }, stock: 8, sku: "MUG-UNIQ-01" }],
        },
      })
    );
    assert.equal(crossRes.status, 409);
    const crossBody = (await crossRes.json()) as { error: string };
    assert.match(crossBody.error, /already used/i);
  });

  it("duplicates a product as an inactive draft with unique slug and distinct variant SKUs", async () => {
    const cat = await createTestCategory(adminToken, { name: "Bottles" });
    const listRoute = await import("@/app/api/v1/admin/products/route");
    const dupRoute = await import("@/app/api/v1/admin/products/[id]/duplicate/route");

    const createRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Steel Sipper",
          categoryId: cat._id,
          basePrice: 599,
          compareAtPrice: 799,
          isFeatured: true,
          isActive: true,
          images: ["https://example.com/bottle.png"],
          attributes: { material: "Stainless Steel" },
          customFields: [{ label: "Leakproof", value: "Yes" }],
          variants: [
            { attributes: { capacity: "500ml", color: "Black" }, stock: 15, sku: "BOT-500-BLK" },
            { attributes: { capacity: "750ml", color: "White" }, stock: 7, sku: "BOT-750-WHT" },
          ],
        },
      })
    );
    assert.equal(createRes.status, 201);
    const orig = (await createRes.json()) as {
      productId: string;
      product: { slug: string; variants: Array<{ sku: string }> };
    };

    const dupRes = await dupRoute.POST(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${orig.productId}/duplicate`, {
        method: "POST",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: orig.productId }) }
    );
    assert.equal(dupRes.status, 201);
    const dup = (await dupRes.json()) as {
      productId: string;
      product: {
        name: string;
        slug: string;
        isActive: boolean;
        isFeatured: boolean;
        basePrice: number;
        variants: Array<{ sku: string; stock: number }>;
        customFields: Array<{ label: string; value: string }>;
      };
    };

    assert.notEqual(dup.productId, orig.productId);
    assert.equal(dup.product.name, "Steel Sipper (Copy)");
    assert.notEqual(dup.product.slug, orig.product.slug);
    assert.equal(dup.product.isActive, false);
    assert.equal(dup.product.isFeatured, false);
    assert.equal(dup.product.basePrice, 599);
    assert.deepEqual(dup.product.customFields, [{ label: "Leakproof", value: "Yes" }]);
    assert.equal(dup.product.variants.length, 2);

    const origSkus = new Set(orig.product.variants.map((v) => v.sku));
    for (const v of dup.product.variants) {
      assert.ok(v.sku.length > 0);
      assert.equal(origSkus.has(v.sku), false);
    }
  });

  it("preserves existing product attribute values in customFields when removed from category template", async () => {
    const cat = await createTestCategory(adminToken, {
      name: "T-Shirts",
      attributes: [
        { key: "fabric", label: "Fabric", type: "text", role: "spec", filterable: true, required: false },
        { key: "gsm", label: "GSM", type: "number", role: "spec", filterable: true, required: false, unit: "GSM" },
      ],
    });

    const prodRoute = await import("@/app/api/v1/admin/products/route");
    const catDetailRoute = await import("@/app/api/v1/admin/categories/[id]/route");
    const prodDetailRoute = await import("@/app/api/v1/admin/products/[id]/route");

    const createRes = await prodRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Oversized Tee",
          categoryId: cat._id,
          basePrice: 699,
          attributes: { fabric: "100% Cotton", gsm: 240 },
          variants: [{ attributes: { size: "L", color: "White" }, stock: 25 }],
        },
      })
    );
    assert.equal(createRes.status, 201);
    const { productId } = (await createRes.json()) as { productId: string };

    // Remove GSM field from category
    const patchCatRes = await catDetailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${cat._id}`, {
        method: "PATCH",
        token: adminToken,
        body: {
          attributes: [
            { key: "fabric", label: "Fabric", type: "text", role: "spec", filterable: true, required: false },
          ],
        },
      }),
      { params: Promise.resolve({ id: cat._id }) }
    );
    assert.equal(patchCatRes.status, 200);

    const getProdRes = await prodDetailRoute.GET(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/products/${productId}`, {
        token: adminToken,
      }),
      { params: Promise.resolve({ id: productId }) }
    );
    assert.equal(getProdRes.status, 200);
    const { product } = (await getProdRes.json()) as {
      product: {
        attributes: Record<string, string | number>;
        customFields: Array<{ label: string; value: string }>;
      };
    };

    assert.equal(product.attributes.fabric, "100% Cotton");
    assert.equal(product.attributes.gsm, undefined);
    assert.deepEqual(product.customFields, [{ label: "GSM", value: "240 GSM" }]);
  });

  it("public GET /api/products filters by category, attr.<key>, price, customizationMode, featured, and search; GET /api/products/[slug] includes category metadata", async () => {
    const teeCat = await createTestCategory(adminToken, {
      name: "T-Shirts & Hoodies",
      customizationMode: "live_preview",
      customizationOptional: false,
      defaultCustomizationPrice: 50,
      attributes: [
        { key: "size", label: "Size", type: "select", options: ["M", "L"], role: "variant", filterable: true, required: true },
        { key: "color", label: "Color", type: "color", options: ["Black:#111827", "White:#FFFFFF"], role: "variant", filterable: true, required: true },
        { key: "gsm", label: "GSM", type: "number", role: "spec", filterable: true, required: false, unit: "GSM" },
      ],
    });
    const mugCat = await createTestCategory(adminToken, {
      name: "Mugs",
      customizationMode: "upload_notes",
    });

    const prodRoute = await import("@/app/api/v1/admin/products/route");
    const pubListRoute = await import("@/app/api/products/route");
    const pubDetailRoute = await import("@/app/api/products/[slug]/route");

    const postProduct = async (body: Record<string, unknown>) => {
      const res = await prodRoute.POST(
        makeAdminRequest("http://localhost:3000/api/v1/admin/products", {
          method: "POST",
          token: adminToken,
          body,
        })
      );
      assert.equal(res.status, 201);
      return (await res.json()) as { product: { slug: string } };
    };

    const p1 = await postProduct({
      name: "Heavyweight Black Tee",
      categoryId: teeCat._id,
      basePrice: 599,
      isFeatured: true,
      isActive: true,
      attributes: { gsm: 240 },
      variants: [
        { attributes: { size: "L", color: "Black:#111827" }, stock: 10 },
      ],
    });

    await postProduct({
      name: "Light White Tee",
      categoryId: teeCat._id,
      basePrice: 399,
      isFeatured: false,
      isActive: true,
      customizationModeOverride: "none",
      attributes: { gsm: 180 },
      variants: [
        { attributes: { size: "M", color: "White:#FFFFFF" }, stock: 20 },
      ],
    });

    await postProduct({
      name: "Photo Ceramic Mug",
      categoryId: mugCat._id,
      basePrice: 299,
      isFeatured: true,
      isActive: true,
      attributes: { material: "Ceramic" },
      variants: [{ attributes: { capacity: "11oz" }, stock: 30 }],
    });

    // Draft product should not appear publicly
    await postProduct({
      name: "Hidden Draft Tee",
      categoryId: teeCat._id,
      basePrice: 499,
      isActive: false,
      attributes: { gsm: 240 },
      variants: [{ attributes: { size: "L", color: "Black:#111827" }, stock: 5 }],
    });

    // Category filter
    const byCat = await pubListRoute.GET(
      new NextRequest(`http://localhost:3000/api/products?category=${teeCat.slug}`)
    );
    assert.equal(byCat.status, 200);
    const byCatData = (await byCat.json()) as { products: Array<{ name: string }> };
    assert.equal(byCatData.products.length, 2);

    // Dynamic attribute filter: spec attr gsm=240 AND variant attr color=Black
    const byAttr = await pubListRoute.GET(
      new NextRequest(
        `http://localhost:3000/api/products?category=${teeCat.slug}&attr.gsm=240&attr.color=Black`
      )
    );
    const byAttrData = (await byAttr.json()) as { products: Array<{ name: string }> };
    assert.deepEqual(
      byAttrData.products.map((p) => p.name),
      ["Heavyweight Black Tee"]
    );

    // Dynamic attribute comma-separated OR filter within one key
    const byAttrOr = await pubListRoute.GET(
      new NextRequest(
        `http://localhost:3000/api/products?category=${teeCat.slug}&attr.gsm=180,240`
      )
    );
    const byAttrOrData = (await byAttrOr.json()) as { products: Array<{ name: string }> };
    assert.equal(byAttrOrData.products.length, 2);

    // Customization mode filter (respects override!)
    const byModeNone = await pubListRoute.GET(
      new NextRequest("http://localhost:3000/api/products?customizationMode=none")
    );
    const byModeNoneData = (await byModeNone.json()) as { products: Array<{ name: string }> };
    assert.deepEqual(
      byModeNoneData.products.map((p) => p.name),
      ["Light White Tee"]
    );

    // Price range filter
    const byPrice = await pubListRoute.GET(
      new NextRequest("http://localhost:3000/api/products?minPrice=350&maxPrice=450")
    );
    const byPriceData = (await byPrice.json()) as { products: Array<{ name: string }> };
    assert.deepEqual(
      byPriceData.products.map((p) => p.name),
      ["Light White Tee"]
    );

    // Search + featured
    const byFeatured = await pubListRoute.GET(
      new NextRequest("http://localhost:3000/api/products?featured=true")
    );
    const byFeaturedData = (await byFeatured.json()) as { products: Array<{ name: string }> };
    assert.equal(byFeaturedData.products.length, 2);

    // Detail endpoint includes category metadata and resolvedCustomizationMode
    const detailRes = await pubDetailRoute.GET(
      new NextRequest(`http://localhost:3000/api/products/${p1.product.slug}`),
      { params: Promise.resolve({ slug: p1.product.slug }) }
    );
    assert.equal(detailRes.status, 200);
    const detailData = (await detailRes.json()) as {
      resolvedCustomizationMode: string;
      product: { name: string; resolvedCustomizationMode: string };
      category: {
        name: string;
        slug: string;
        customizationMode: string;
        defaultCustomizationPrice: number;
        attributes: Array<{ key: string }>;
      };
    };
    assert.equal(detailData.resolvedCustomizationMode, "live_preview");
    assert.equal(detailData.product.resolvedCustomizationMode, "live_preview");
    assert.equal(detailData.category.name, "T-Shirts & Hoodies");
    assert.equal(detailData.category.slug, teeCat.slug);
    assert.equal(detailData.category.defaultCustomizationPrice, 50);
    assert.equal(detailData.category.attributes.length, 3);
  });
});

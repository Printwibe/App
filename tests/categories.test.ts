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

describe("Dynamic Categories, Attribute Templates & Admin Categories API", () => {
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

  it("seedDefaultCategories creates 7 starting categories idempotently without WIP prices or SKUs", async () => {
    const { seedDefaultCategories } = await import("@/lib/categories");
    const { getDatabase } = await import("@/lib/mongodb");

    const first = await seedDefaultCategories();
    assert.equal(first.created, 7);
    assert.equal(first.skipped, 0);
    assert.equal(first.total, 7);

    const second = await seedDefaultCategories();
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 7);
    assert.equal(second.total, 7);

    const db = await getDatabase();
    const categories = await db.collection("categories").find({}).sort({ sortOrder: 1 }).toArray();
    assert.equal(categories.length, 7);

    const names = categories.map((c) => c.name);
    assert.deepEqual(names, [
      "T-Shirts & Hoodies",
      "Mugs & Glassware",
      "Sipper Bottles",
      "Photoframes",
      "Pouches, Tote Bags & Mouse Pads",
      "Pillows & Fridge Magnets",
      "Bamboo Gifts & Lampshades",
    ]);

    for (const cat of categories) {
      assert.equal("price" in cat, false);
      assert.equal("sku" in cat, false);
      assert.ok(typeof cat.slug === "string" && cat.slug.length > 0);
      assert.ok(Array.isArray(cat.attributes) && cat.attributes.length > 0);
    }
  });

  it("rejects unauthenticated requests to all admin category routes with 401", async () => {
    const fakeId = new ObjectId().toHexString();
    const listRoute = await import("@/app/api/v1/admin/categories/route");
    const detailRoute = await import("@/app/api/v1/admin/categories/[id]/route");
    const reorderRoute = await import("@/app/api/v1/admin/categories/reorder/route");

    const resListGet = await listRoute.GET(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories")
    );
    assert.equal(resListGet.status, 401);

    const resListPost = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        body: { name: "Phone Cases" },
      })
    );
    assert.equal(resListPost.status, 401);

    const resDetailGet = await detailRoute.GET(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${fakeId}`),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(resDetailGet.status, 401);

    const resDetailPatch = await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${fakeId}`, {
        method: "PATCH",
        body: { name: "Updated" },
      }),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(resDetailPatch.status, 401);

    const resDetailDelete = await detailRoute.DELETE(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${fakeId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: fakeId }) }
    );
    assert.equal(resDetailDelete.status, 401);

    const resReorder = await reorderRoute.PATCH(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories/reorder", {
        method: "PATCH",
        body: { ids: [fakeId] },
      })
    );
    assert.equal(resReorder.status, 401);
  });

  it("admin can create a category with custom spec & variant fields and auto-generated unique slug; renaming keeps slug immutable", async () => {
    const listRoute = await import("@/app/api/v1/admin/categories/route");
    const detailRoute = await import("@/app/api/v1/admin/categories/[id]/route");

    const createRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Phone Cases",
          description: "Custom printed cases",
          customizationMode: "live_preview",
          customizationOptional: true,
          defaultCustomizationPrice: 50,
          isFeatured: true,
          isActive: true,
          previewTemplates: [
            {
              id: "back",
              label: "Back",
              mockupUrl: "https://mock.blob.vercel-storage.com/phone-back.png",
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
              label: "Material",
              type: "text",
              role: "spec",
              filterable: true,
              required: false,
            },
          ],
        },
      })
    );
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      category: { _id: string; slug: string; name: string; attributes: Array<{ key: string }> };
    };
    const cat = createdBody.category;
    assert.equal(cat.slug, "phone-cases");
    assert.equal(cat.attributes[0].key, "phone-model");
    assert.equal(cat.attributes[1].key, "material");

    // Duplicate name gets unique slug suffix
    const dupRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Phone Cases" },
      })
    );
    assert.equal(dupRes.status, 201);
    const dupBody = (await dupRes.json()) as { category: { slug: string } };
    assert.equal(dupBody.category.slug, "phone-cases-2");

    // Renaming and even passing slug in body must keep original slug immutable
    const patchRes = await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${cat._id}`, {
        method: "PATCH",
        token: adminToken,
        body: {
          name: "Custom Mobile Covers",
          slug: "hacked-slug",
        },
      }),
      { params: Promise.resolve({ id: cat._id }) }
    );
    assert.equal(patchRes.status, 200);
    const patchedBody = (await patchRes.json()) as {
      category: { name: string; slug: string };
    };
    assert.equal(patchedBody.category.name, "Custom Mobile Covers");
    assert.equal(patchedBody.category.slug, "phone-cases");
  });

  it("reordering and toggling active/featured reflect in public GET /api/categories and GET /api/categories/[slug]", async () => {
    const listRoute = await import("@/app/api/v1/admin/categories/route");
    const detailRoute = await import("@/app/api/v1/admin/categories/[id]/route");
    const reorderRoute = await import("@/app/api/v1/admin/categories/reorder/route");
    const publicListRoute = await import("@/app/api/categories/route");
    const publicDetailRoute = await import("@/app/api/categories/[slug]/route");

    const aRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Alpha", isActive: true, isFeatured: true },
      })
    );
    const bRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Beta", isActive: true, isFeatured: false },
      })
    );
    const cRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Gamma", isActive: true, isFeatured: true },
      })
    );

    const a = ((await aRes.json()) as { category: { _id: string; slug: string } }).category;
    const b = ((await bRes.json()) as { category: { _id: string; slug: string } }).category;
    const c = ((await cRes.json()) as { category: { _id: string; slug: string } }).category;

    // Reorder: Gamma, Beta, Alpha
    const reorderRes = await reorderRoute.PATCH(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories/reorder", {
        method: "PATCH",
        token: adminToken,
        body: { ids: [c._id, b._id, a._id] },
      })
    );
    assert.equal(reorderRes.status, 200);

    // Hide Beta
    const hideRes = await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${b._id}`, {
        method: "PATCH",
        token: adminToken,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: b._id }) }
    );
    assert.equal(hideRes.status, 200);

    // Public list should return [Gamma, Alpha]
    const pubRes = await publicListRoute.GET(
      new NextRequest("http://localhost:3000/api/categories")
    );
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as { categories: Array<{ slug: string }> };
    assert.deepEqual(
      pubBody.categories.map((x) => x.slug),
      [c.slug, a.slug]
    );

    // Featured filter
    await detailRoute.PATCH(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${a._id}`, {
        method: "PATCH",
        token: adminToken,
        body: { isFeatured: false },
      }),
      { params: Promise.resolve({ id: a._id }) }
    );
    const featRes = await publicListRoute.GET(
      new NextRequest("http://localhost:3000/api/categories?featured=true")
    );
    assert.equal(featRes.status, 200);
    const featBody = (await featRes.json()) as { categories: Array<{ slug: string }> };
    assert.deepEqual(
      featBody.categories.map((x) => x.slug),
      [c.slug]
    );

    // Hidden category returns 404 on public slug endpoint
    const hiddenDetailRes = await publicDetailRoute.GET(
      new NextRequest(`http://localhost:3000/api/categories/${b.slug}`),
      { params: Promise.resolve({ slug: b.slug }) }
    );
    assert.equal(hiddenDetailRes.status, 404);
  });

  it("removing an attribute preserves existing values in product customFields", async () => {
    const listRoute = await import("@/app/api/v1/admin/categories/route");
    const detailRoute = await import("@/app/api/v1/admin/categories/[id]/route");
    const { getDatabase } = await import("@/lib/mongodb");

    const createRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Apparel",
          attributes: [
            { key: "fabric", label: "Fabric", type: "text", role: "spec", filterable: true, required: false },
            { key: "gsm", label: "GSM", type: "number", role: "spec", filterable: true, required: false, unit: "GSM" },
          ],
        },
      })
    );
    const cat = ((await createRes.json()) as { category: { _id: string; slug: string } }).category;

    const db = await getDatabase();
    const productInsert = await db.collection("products").insertOne({
      name: "Heavyweight Tee",
      slug: "heavyweight-tee",
      description: "Test tee",
      categoryId: new ObjectId(cat._id),
      category: cat.slug,
      basePrice: 499,
      customizationPrice: 100,
      images: [],
      variants: [],
      attributes: { fabric: "Cotton", gsm: 240 },
      customFields: [],
      allowCustomization: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Remove GSM attribute
    const patchRes = await detailRoute.PATCH(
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
    assert.equal(patchRes.status, 200);

    const updatedProduct = await db.collection("products").findOne({ _id: productInsert.insertedId });
    assert.equal(updatedProduct?.attributes?.fabric, "Cotton");
    assert.equal(updatedProduct?.attributes?.gsm, undefined);
    assert.deepEqual(updatedProduct?.customFields, [{ label: "GSM", value: "240 GSM" }]);
  });

  it("blocks deleting a category referenced by products (categoryId or legacy slug) with 409; allows deleting empty category", async () => {
    const listRoute = await import("@/app/api/v1/admin/categories/route");
    const detailRoute = await import("@/app/api/v1/admin/categories/[id]/route");
    const { getDatabase } = await import("@/lib/mongodb");

    const usedRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Mugs" },
      })
    );
    const usedCat = ((await usedRes.json()) as { category: { _id: string; slug: string } }).category;

    const legacyRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Bottle" },
      })
    );
    const legacyCat = ((await legacyRes.json()) as { category: { _id: string; slug: string } }).category;

    const emptyRes = await listRoute.POST(
      makeAdminRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "Stickers" },
      })
    );
    const emptyCat = ((await emptyRes.json()) as { category: { _id: string; slug: string } }).category;

    const db = await getDatabase();
    await db.collection("products").insertMany([
      {
        name: "Ceramic Mug",
        slug: "ceramic-mug",
        categoryId: new ObjectId(usedCat._id),
        category: usedCat.slug,
        basePrice: 299,
        customizationPrice: 0,
        images: [],
        variants: [],
        allowCustomization: true,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "Legacy Sipper",
        slug: "legacy-sipper",
        category: legacyCat.slug, // no categoryId, legacy string match
        basePrice: 599,
        customizationPrice: 0,
        images: [],
        variants: [],
        allowCustomization: true,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const delUsedRes = await detailRoute.DELETE(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${usedCat._id}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: usedCat._id }) }
    );
    assert.equal(delUsedRes.status, 409);
    const delUsedBody = (await delUsedRes.json()) as { error: string };
    assert.match(delUsedBody.error, /hide|move|reassign/i);

    const delLegacyRes = await detailRoute.DELETE(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${legacyCat._id}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: legacyCat._id }) }
    );
    assert.equal(delLegacyRes.status, 409);

    const delEmptyRes = await detailRoute.DELETE(
      makeAdminRequest(`http://localhost:3000/api/v1/admin/categories/${emptyCat._id}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: emptyCat._id }) }
    );
    assert.equal(delEmptyRes.status, 200);

    const checkDeleted = await db.collection("categories").findOne({ _id: new ObjectId(emptyCat._id) });
    assert.equal(checkDeleted, null);
  });
});

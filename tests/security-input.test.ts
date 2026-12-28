import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

let db: Db;

describe("Input security", () => {
  before(async () => {
    db = (await startTestDb()).db;
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("treats product search as plain text and limits the page size", async () => {
    await db.collection("products").insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        name: i === 0 ? "Mug (300ml)" : `Tee ${i}`,
        slug: `p-${i}`,
        category: "x",
        basePrice: 100 + i,
        isActive: true,
        variants: [],
      }))
    );
    const { GET } = await import("@/app/api/products/route");
    const search = async (query: string) =>
      (await GET(new NextRequest(`http://localhost:3000/api/products?${query}`))).json();

    assert.equal((await search("search=.*")).pagination.total, 0);
    assert.equal((await search(`search=${encodeURIComponent("(300ml)")}`)).pagination.total, 1);
    assert.equal((await search(`search=${encodeURIComponent("(")}`)).pagination.total, 1);

    const big = await search("limit=100000");
    assert.equal(big.products.length, 100);
    assert.equal(big.pagination.total, 105);
    assert.equal((await search("limit=100&page=2&sort=price_asc")).products[0].basePrice, 200);
  });

  it("rejects files whose content does not match the type, and active SVGs", async () => {
    const { findContentProblem } = await import("@/lib/file-content");
    const check = (content: string | Uint8Array<ArrayBuffer>, type: string) =>
      findContentProblem(new File([content], "f", { type }), type);
    const svg = (inner: string) =>
      check(`<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`, "image/svg+xml");

    assert.ok(await check("<html><script>alert(1)</script></html>", "image/png"));
    assert.ok(await check("MZ", "application/pdf"));
    assert.ok(await check("plain text", "image/svg+xml"));
    assert.equal(await check(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), "image/png"), null);

    for (const bad of [
      "<script>alert(1)</script>",
      "<svg:script/>",
      '<rect onload="alert(1)"/>',
      '<rect/onclick ="alert(1)"/>',
      "<foreignObject><body/></foreignObject>",
      '<a href="javascript:alert(1)"/>',
      '<a href="&#106;avascript:alert(1)"/>',
      '<image href="https://evil.example/track.png"/>',
      '<image href="data:image/svg+xml,x"/>',
      '<set attributeName="xlink:href" to="x"/>',
    ]) {
      assert.ok(await svg(bad), bad);
    }
    for (const good of [
      '<path d="M0 0" fill="url(#g)"/><text>Buy one = get one</text>',
      '<image xlink:href="data:image/png;base64,iVBORw0KGgo="/>',
      '<use href="#shape"/>',
    ]) {
      assert.equal(await svg(good), null, good);
    }
  });

  it("rejects wrong types, extra fields and huge values on every write route", async () => {
    const { generateToken } = await import("@/lib/auth");
    const adminToken = await createTestAdminToken();
    const userId = new ObjectId();
    const productId = new ObjectId();
    await db.collection("users").insertOne({ _id: userId, name: "Asha", email: "a@example.com", role: "user", addresses: [] });
    await db.collection("carts").insertOne({ userId, items: [{ productId, variant: {}, quantity: 2 }] });
    const call = async (
      route: { [method: string]: unknown },
      method: string,
      body: unknown,
      id = String(userId)
    ) => {
      const handler = route[method] as (r: NextRequest, c: unknown) => Promise<Response>;
      const request = new NextRequest("http://localhost:3000/api/x", {
        method,
        headers: { cookie: `auth-token=${generateToken(String(userId), "user")}; admin-token=${adminToken}` },
        body: JSON.stringify(body),
      });
      return (await handler(request, { params: Promise.resolve({ id }) })).status;
    };
    const load = () => db.collection("users").findOne({ _id: userId });

    const profile = await import("@/app/api/user/profile/route");
    for (const bad of [{ name: { $gt: "" } }, { name: "x".repeat(200) }, { phone: "<b>" }, { dob: "soon" }]) {
      assert.equal(await call(profile, "PUT", bad), 400, JSON.stringify(bad));
    }
    assert.equal(await call(profile, "PUT", { name: "Asha K", phone: "", dob: "1990-05-01", role: "admin" }), 200);
    assert.equal((await load())?.role, "user");
    assert.ok((await load())?.dob instanceof Date);
    assert.equal(await call(profile, "PUT", { dob: "" }), 200);
    assert.equal((await load())?.dob, null);

    const addresses = await import("@/app/api/user/addresses/route");
    const good = { house: "1", street: "Main", city: "Pune", state: "MH", postalCode: "411001" };
    assert.equal(await call(addresses, "POST", { ...good, postalCode: "1" }), 400);
    assert.equal(await call(addresses, "POST", { ...good, street: ["a"] }), 400);
    assert.equal(await call(addresses, "POST", good), 200);

    const cart = await import("@/app/api/cart/route");
    for (const bad of [
      { itemIndex: 0, quantity: "5" },
      { itemIndex: 0, quantity: 1.5 },
      { itemIndex: 0, quantity: 1e9 },
      { itemIndex: "0.price", quantity: 1 },
      { itemIndex: 1e6, quantity: 1 },
    ]) {
      assert.equal(await call(cart, "PUT", bad), 400, JSON.stringify(bad));
    }
    await call(cart, "PUT", { itemIndex: 900, quantity: 1 });
    const items = () => db.collection("carts").findOne({ userId }).then((c) => c?.items);
    assert.equal((await items()).length, 1);
    await call(cart, "PUT", { itemIndex: 0, quantity: 3 });
    assert.equal((await items())[0].quantity, 3);
    await call(cart, "PUT", { itemIndex: 0, quantity: 0 });
    assert.equal((await items()).length, 0);
    assert.equal(await call(cart, "POST", { productId: { $gt: "" }, quantity: 1 }), 400);

    const bulk = await import("@/app/api/bulk-quotes/route");
    const quote = { name: "Asha", phone: "9876543210", quantity: 100 };
    for (const designFileUrl of ["javascript:alert(1)", "https://evil.example/bulk-quotes/a.pdf"]) {
      assert.equal(await call(bulk, "POST", { ...quote, designFileUrl }), 400, designFileUrl);
    }
    assert.equal(await call(bulk, "POST", quote), 201);

    const adminUsers = await import("@/app/api/v1/admin/users/[id]/route");
    assert.equal(await call(adminUsers, "PUT", { email: "x@example.com" }), 400);
    assert.equal(await call(adminUsers, "PUT", { status: "inactive" }, "not-an-id"), 400);
    assert.equal(await call(adminUsers, "PUT", { status: "inactive" }), 200);
  });

  it("admin image errors do not show internal details", async () => {
    const { setBlobDeleteHandler } = await import("@/lib/artwork-url");
    const { DELETE } = await import("@/app/api/v1/admin/upload/delete/route");
    const adminToken = await createTestAdminToken();
    const remove = (url: unknown) =>
      DELETE(
        new NextRequest("http://localhost:3000/api/v1/admin/upload/delete", {
          method: "DELETE",
          headers: { cookie: `admin-token=${adminToken}` },
          body: JSON.stringify({ url }),
        })
      );
    const store = "https://test.public.blob.vercel-storage.com";
    assert.equal((await remove(`${store}/designs/someone/a.png`)).status, 400);
    assert.equal((await remove({ includes: 1 })).status, 400);
    setBlobDeleteHandler(async () => {
      throw new Error("secret internal detail");
    });
    try {
      const res = await remove(`${store}/products/tee.png`);
      assert.equal(res.status, 500);
      assert.doesNotMatch(await res.text(), /secret/);
    } finally {
      setBlobDeleteHandler(null);
    }
  });

  it("changing or deleting a product removes only its own photos from storage", async () => {
    const { setBlobDeleteHandler } = await import("@/lib/artwork-url");
    const { PUT, DELETE } = await import("@/app/api/v1/admin/products/[id]/route");
    const adminToken = await createTestAdminToken();
    const store = "https://test.public.blob.vercel-storage.com";
    const unsafe = [
      `${store}/designs/someone/a.png`,
      "https://evil.example/products/a.png?x=blob.vercel-storage.com",
      "https://other.public.blob.vercel-storage.com/products/a.png",
    ];
    const _id = new ObjectId();
    await db.collection("products").insertOne({
      _id,
      name: "Tee",
      slug: "tee",
      category: "x",
      basePrice: 100,
      isActive: true,
      variants: [],
      images: [`${store}/products/old.png`, `${store}/products/kept.png`, ...unsafe],
    });
    const call = (handler: typeof PUT | typeof DELETE, method: string, body?: object) =>
      handler(
        new NextRequest(`http://localhost:3000/api/v1/admin/products/${_id}`, {
          method,
          headers: { cookie: `admin-token=${adminToken}` },
          body: body && JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: String(_id) }) }
      );

    const deleted: string[] = [];
    setBlobDeleteHandler(async (url) => {
      deleted.push(url);
    });
    try {
      assert.equal((await call(PUT, "PUT", { images: [`${store}/products/kept.png`] })).status, 200);
      assert.deepEqual(deleted, [`${store}/products/old.png`]);

      deleted.length = 0;
      await db.collection("products").updateOne({ _id }, { $push: { images: { $each: unsafe } } } as never);
      assert.equal((await call(DELETE, "DELETE")).status, 200);
      assert.deepEqual(deleted, [`${store}/products/kept.png`]);
    } finally {
      setBlobDeleteHandler(null);
    }
  });
});

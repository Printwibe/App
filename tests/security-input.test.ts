import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import type { Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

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
});

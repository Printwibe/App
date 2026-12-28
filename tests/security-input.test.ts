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
});

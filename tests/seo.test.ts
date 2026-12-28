import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";
import type { StorefrontProduct } from "@/components/storefront/types";

const SITE = "https://shop.example";

const product: StorefrontProduct = {
  name: "Photo Mug",
  slug: "photo-mug",
  description: "A mug.",
  category: "mugs",
  basePrice: 300,
  customizationPrice: 50,
  resolvedCustomizationMode: "none",
  images: ["/uploads/mug.jpg"],
  variants: [
    { size: "S", color: "", sku: "S1", stock: 0 },
    { size: "L", color: "", sku: "L1", stock: 2, priceOverride: 400 },
  ],
} as StorefrontProduct;

describe("SEO", () => {
  const originalUrl = process.env.NEXT_PUBLIC_APP_URL;

  before(async () => {
    process.env.NEXT_PUBLIC_APP_URL = `${SITE}/`;
    await startTestDb();
  });
  beforeEach(async () => {
    await clearTestDb();
  });
  after(async () => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = originalUrl;
    await stopTestDb();
  });

  async function catalogMetadata(searchParams: Record<string, string>) {
    const { generateMetadata } = await import("@/app/products/page");
    return generateMetadata({ searchParams: Promise.resolve(searchParams) });
  }

  async function addMugCategory() {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const _id = new ObjectId();
    await db.collection("categories").insertOne({
      _id,
      name: "Custom Mugs",
      slug: "mugs",
      isActive: true,
      updatedAt: new Date("2026-02-01T00:00:00Z"),
    });
    return { db, _id };
  }

  it("uses the real shop address when none is configured", async () => {
    const { getSiteUrl } = await import("@/lib/seo");
    delete process.env.NEXT_PUBLIC_APP_URL;
    try {
      assert.equal(getSiteUrl(), "https://www.printwibe.com");
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = `${SITE}/`;
    }
  });

  it("gives category and numbered pages their own address, without tracking parameters", async () => {
    await addMugCategory();
    const first = await catalogMetadata({ category: "mugs", utm_source: "insta" });
    assert.equal(first.title, "Custom Mugs");
    assert.equal(first.alternates?.canonical, `${SITE}/products?category=mugs`);
    assert.equal(first.robots, undefined);

    const second = await catalogMetadata({ category: "mugs", page: "2" });
    assert.equal(second.alternates?.canonical, `${SITE}/products?category=mugs&page=2`);
  });

  it("keeps filtered lists and unknown categories out of search results", async () => {
    for (const params of [
      { search: "mug" },
      { sort: "price_asc" },
      { "attr.color": "Red" },
      { category: "nope" },
    ] as Record<string, string>[]) {
      const metadata = await catalogMetadata(params);
      assert.deepEqual(metadata.robots, { index: false, follow: true }, JSON.stringify(params));
    }
  });

  it("states the real price range and stock of a product", async () => {
    const { productJsonLd } = await import("@/lib/structured-data");
    const range = productJsonLd(product).offers as Record<string, unknown>;
    assert.equal(range["@type"], "AggregateOffer");
    assert.equal(range.lowPrice, 300);
    assert.equal(range.highPrice, 400);
    assert.equal(range.availability, "https://schema.org/InStock");

    const single = productJsonLd({
      ...product,
      resolvedCustomizationMode: "live_preview",
      variants: [{ size: "S", color: "", sku: "S1", stock: 0 }],
    } as StorefrontProduct);
    const offer = single.offers as Record<string, unknown>;
    assert.equal(offer.price, 350, "the customization fee shown on the page is included");
    assert.equal(offer.availability, "https://schema.org/OutOfStock");
    assert.deepEqual(single.image, [`${SITE}/uploads/mug.jpg`]);
  });

  it("does not let database text close the structured data script", async () => {
    const { serializeJsonLd } = await import("@/lib/structured-data");
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    assert.ok(!json.includes("<"));
    assert.equal(JSON.parse(json).name, "</script><script>alert(1)</script>");
  });

  it("lists used categories in the sitemap, with real dates and escaped image addresses", async () => {
    const { db, _id } = await addMugCategory();
    await db.collection("categories").insertOne({ name: "Empty", slug: "empty", isActive: true });
    await db.collection("products").insertOne({
      name: "Photo Mug",
      slug: "photo-mug",
      category: "old-name",
      categoryId: _id,
      images: ["https://img.example/a.jpg?w=1&h=2"],
      isActive: true,
      updatedAt: new Date("2026-01-10T00:00:00Z"),
    });

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const find = (path: string) => entries.find((entry) => entry.url === `${SITE}${path}`);

    assert.ok(find("/products?category=mugs"));
    assert.equal(find("/products?category=empty"), undefined);
    assert.equal(find("/contact")?.lastModified, undefined);
    assert.deepEqual(find("/products/photo-mug")?.lastModified, new Date("2026-01-10T00:00:00Z"));
    assert.deepEqual(find("/products/photo-mug")?.images, ["https://img.example/a.jpg?w=1&amp;h=2"]);
  });

  it("marks private pages noindex and lets crawlers see that", async () => {
    const { default: nextConfig } = await import("../next.config.mjs");
    const rules = await nextConfig.headers!();
    const noindex = rules
      .filter((rule) => rule.headers.some((h) => h.key === "X-Robots-Tag" && h.value === "noindex"))
      .map((rule) => rule.source);
    for (const path of ["/login", "/cart", "/checkout/:path*", "/profile/:path*", "/v1/:path*"]) {
      assert.ok(noindex.includes(path), path);
    }

    const { default: robots } = await import("@/app/robots");
    const { rules: robotRules, sitemap } = robots();
    assert.deepEqual([robotRules].flat()[0].disallow, ["/api/"]);
    assert.equal(sitemap, `${SITE}/sitemap.xml`);
  });
});

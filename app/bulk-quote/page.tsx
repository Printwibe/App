import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { getDatabase } from "@/lib/mongodb";
import { mergePublicSettings } from "@/lib/storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { BulkQuoteClient } from "@/components/storefront/bulk-quote-client";
import type { StorefrontCategory } from "@/components/storefront/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Request a Bulk Quote",
  description:
    "Get custom pricing for corporate orders, team apparel, event merchandise, and personalized gifts shipped across India.",
  path: "/bulk-quote",
});

interface BulkQuotePageProps {
  searchParams: Promise<{ product?: string; category?: string }>;
}

export default async function BulkQuotePage({ searchParams }: BulkQuotePageProps) {
  const params = await searchParams;
  const db = await getDatabase();

  const [rawSettings, rawCategories, rawProducts] = await Promise.all([
    db.collection("settings").findOne({}),
    db
      .collection("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
    db
      .collection("products")
      .find({ isActive: true })
      .project({ _id: 1, name: 1, slug: 1, category: 1 })
      .sort({ name: 1 })
      .toArray(),
  ]);

  const settings = mergePublicSettings(rawSettings);

  const categories: StorefrontCategory[] = rawCategories.map((c) => ({
    _id: c._id?.toString(),
    name: String(c.name || ""),
    slug: String(c.slug || ""),
    description: typeof c.description === "string" ? c.description : "",
    imageUrl: typeof c.imageUrl === "string" ? c.imageUrl : "",
    customizationMode: c.customizationMode || "upload_notes",
    customizationOptional: Boolean(c.customizationOptional),
    defaultCustomizationPrice:
      typeof c.defaultCustomizationPrice === "number" ? c.defaultCustomizationPrice : 0,
    attributes: Array.isArray(c.attributes) ? c.attributes : [],
    sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : 0,
    isFeatured: Boolean(c.isFeatured),
    isActive: Boolean(c.isActive),
  }));

  const products = rawProducts.map((p) => ({
    _id: p._id?.toString() || "",
    name: String(p.name || ""),
    slug: String(p.slug || ""),
    category: String(p.category || ""),
  }));

  return (
    <StorefrontShell settings={settings} categories={categories}>
      {/* Hero Banner */}
      <section className="border-b border-[#e2e8f0] bg-[#f1f5f9]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0369a1]">
            Small Business &amp; Corporate Orders
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0f2744] sm:text-4xl">
            Request a Bulk Quote
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#475569] sm:text-base">
            Ordering for a team, event, or business? Share your quantities and artwork below — we&apos;ll reply with custom pricing and delivery timelines across India.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <BulkQuoteClient
          categories={categories}
          products={products}
          whatsappNumber={settings.whatsappNumber}
          initialProductSlug={params.product}
          initialCategorySlug={params.category}
        />
      </section>
    </StorefrontShell>
  );
}

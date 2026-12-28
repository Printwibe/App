import { Suspense } from "react";
import type { Metadata } from "next";
import { getPaging } from "@/lib/search";
import { searchCatalog } from "@/lib/catalog";
import { countProductsByCategory } from "@/lib/categories";
import { extractAttributeFilters } from "@/lib/products";
import { loadStorefront, toStorefrontProduct } from "@/lib/storefront-data";
import { categoryPath, hasCatalogFilters, pageMetadata, toMetaDescription } from "@/lib/seo";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CatalogClient } from "@/components/storefront/catalog-client";

export const dynamic = "force-dynamic";

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function toUrlParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(raw)) {
    if (Array.isArray(val)) {
      for (const v of val) params.append(key, v);
    } else if (typeof val === "string") {
      params.set(key, val);
    }
  }
  return params;
}

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const params = toUrlParams(await searchParams);
  const slug = params.get("category")?.trim() || "";
  const { page } = getPaging(params);

  const category = slug
    ? (await loadStorefront()).categoryDocs.find((doc) => doc.slug === slug)
    : undefined;

  const name = category?.name ?? "Shop Custom Printed Products";
  const title = page > 1 ? `${name} - Page ${page}` : name;
  const description = category
    ? toMetaDescription(
        category.description,
        `Customize and order ${category.name} online with GST-inclusive INR pricing and all-India shipping.`
      )
    : "Browse custom printed T-shirts, mugs, bottles, photo frames and personalized gifts, delivered across India.";

  // Filtered lists and unknown categories are for visitors, not for search results.
  if (hasCatalogFilters(params) || (slug && !category)) {
    return { title, description, robots: { index: false, follow: true } };
  }

  return pageMetadata({
    title,
    description,
    path: categoryPath(slug, page),
    image: category?.imageUrl ? { url: category.imageUrl, alt: category.name } : undefined,
  });
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const urlParams = toUrlParams(await searchParams);
  const get = (name: string) => urlParams.get(name)?.trim() || "";

  const { db, settings, categoryDocs, categories } = await loadStorefront();
  const [counts, { items, pagination }] = await Promise.all([
    countProductsByCategory(db, categoryDocs, true),
    searchCatalog(db, urlParams, categoryDocs, 12),
  ]);

  return (
    <StorefrontShell settings={settings} categories={categories}>
      <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[#475569]">Loading catalog…</div>}>
        <CatalogClient
          categories={categories.map((category) => ({
            ...category,
            productCount: counts.get(category.slug) ?? 0,
          }))}
          initialProducts={items.map(({ product, category }) => toStorefrontProduct(product, category))}
          initialPagination={pagination}
          initialFilters={{
            category: get("category"),
            search: get("search"),
            sort: urlParams.get("sort") || "newest",
            minPrice: get("minPrice"),
            maxPrice: get("maxPrice"),
            customizationMode: get("customizationMode"),
            page: pagination.page,
            attrs: extractAttributeFilters(urlParams),
          }}
        />
      </Suspense>
    </StorefrontShell>
  );
}

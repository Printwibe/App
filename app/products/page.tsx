import { Suspense } from "react";
import type { Metadata } from "next";
import { getDatabase } from "@/lib/mongodb";
import { containsText, getPaging } from "@/lib/search";
import { countProductsInCategory } from "@/lib/categories";
import {
  buildCategorySummary,
  extractAttributeFilters,
  productMatchesAttributeFilters,
  resolveCustomizationMode,
} from "@/lib/products";
import { mergePublicSettings } from "@/lib/storefront";
import { categoryPath, hasCatalogFilters, pageMetadata, toMetaDescription } from "@/lib/seo";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CatalogClient } from "@/components/storefront/catalog-client";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";
import type { Category, Product } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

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
    ? await (await getDatabase()).collection<Category>("categories").findOne({ slug, isActive: true })
    : null;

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

  const categorySlug = urlParams.get("category")?.trim() || "";
  const search = urlParams.get("search")?.trim() || "";
  const sort = urlParams.get("sort") || "newest";
  const minPrice = urlParams.get("minPrice")?.trim() || "";
  const maxPrice = urlParams.get("maxPrice")?.trim() || "";
  const customizationMode = urlParams.get("customizationMode")?.trim() || "";
  const limit = 12;
  const { page } = getPaging(urlParams);
  const skip = (page - 1) * limit;
  const attrFilters = extractAttributeFilters(urlParams);

  const db = await getDatabase();
  const [settingsDoc, rawCategories] = await Promise.all([
    db.collection<StoreSettings>("settings").findOne({}),
    db
      .collection<Category>("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
  ]);

  const catById = new Map<string, Category>();
  const catBySlug = new Map<string, Category>();
  for (const c of rawCategories) {
    if (c._id) catById.set(c._id.toHexString(), c);
    catBySlug.set(c.slug, c);
  }

  const categories: StorefrontCategory[] = await Promise.all(
    rawCategories.map(async (c) => ({
      _id: c._id?.toHexString(),
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      customizationMode: c.customizationMode,
      customizationOptional: c.customizationOptional,
      defaultCustomizationPrice: c.defaultCustomizationPrice,
      attributes: c.attributes ?? [],
      sortOrder: c.sortOrder,
      isFeatured: c.isFeatured,
      isActive: c.isActive,
      productCount: c._id ? await countProductsInCategory(db, c._id, c.slug, true) : 0,
    }))
  );

  const query: Record<string, unknown> = { isActive: true };
  if (categorySlug) {
    const matchedCat = catBySlug.get(categorySlug);
    if (matchedCat?._id) {
      query.$or = [{ category: categorySlug }, { categoryId: matchedCat._id }];
    } else {
      query.category = categorySlug;
    }
  }

  const minVal = minPrice ? Number.parseFloat(minPrice) : Number.NaN;
  const maxVal = maxPrice ? Number.parseFloat(maxPrice) : Number.NaN;
  if (Number.isFinite(minVal) || Number.isFinite(maxVal)) {
    const priceQ: Record<string, number> = {};
    if (Number.isFinite(minVal)) priceQ.$gte = minVal;
    if (Number.isFinite(maxVal)) priceQ.$lte = maxVal;
    query.basePrice = priceQ;
  }

  if (search) {
    const searchClauses = [
      { name: containsText(search) },
      { description: containsText(search) },
      { category: containsText(search) },
      { "variants.sku": containsText(search) },
    ];
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: searchClauses }];
      delete query.$or;
    } else {
      query.$or = searchClauses;
    }
  }

  let sortSpec: Record<string, 1 | -1> = { createdAt: -1 };
  if (sort === "price_asc") sortSpec = { basePrice: 1, createdAt: -1 };
  else if (sort === "price_desc") sortSpec = { basePrice: -1, createdAt: -1 };
  else if (sort === "name_asc") sortSpec = { name: 1 };

  // These two filters need category data, so they run in memory. Every other
  // request loads only its own page from the database.
  const filterInMemory = Boolean(customizationMode) || Object.keys(attrFilters).length > 0;
  const productsCollection = db.collection<Product>("products");
  const cursor = productsCollection.find(query).sort(sortSpec);
  const candidates = await (filterInMemory ? cursor : cursor.skip(skip).limit(limit)).toArray();

  const filtered = candidates
    .map((p) => {
      const cat =
        (p.categoryId ? catById.get(p.categoryId.toHexString()) : undefined) ??
        catBySlug.get(p.category);
      const resolvedCustomizationMode = resolveCustomizationMode(p, cat);
      return { p, cat, resolvedCustomizationMode };
    })
    .filter(({ p, resolvedCustomizationMode }) => {
      if (customizationMode && resolvedCustomizationMode !== customizationMode) return false;
      if (!productMatchesAttributeFilters(p, attrFilters)) return false;
      return true;
    });

  const total = filterInMemory ? filtered.length : await productsCollection.countDocuments(query);
  const initialProducts: StorefrontProduct[] = (
    filterInMemory ? filtered.slice(skip, skip + limit) : filtered
  )
    .map(({ p, cat, resolvedCustomizationMode }) => {
      const summary = cat ? buildCategorySummary(cat) : null;
      return {
        _id: p._id?.toHexString(),
        name: p.name,
        slug: p.slug,
        description: p.description,
        category: p.category,
        categoryId: p.categoryId?.toHexString(),
        basePrice: p.basePrice,
        compareAtPrice: p.compareAtPrice,
        customizationPrice: p.customizationPrice,
        customizationModeOverride: p.customizationModeOverride ?? null,
        resolvedCustomizationMode,
        attributes: p.attributes ?? {},
        customFields: p.customFields ?? [],
        images: p.images ?? [],
        variants: (p.variants ?? []).map((v) => ({
          attributes: v.attributes ?? {},
          size: v.size,
          color: v.color,
          priceOverride: v.priceOverride,
          stock: v.stock,
          sku: v.sku,
        })),
        allowCustomization: p.allowCustomization,
        isFeatured: p.isFeatured,
        isActive: p.isActive,
        categorySummary: summary
          ? {
              _id: summary._id?.toHexString(),
              name: summary.name,
              slug: summary.slug,
              customizationMode: summary.customizationMode,
              attributes: summary.attributes,
            }
          : null,
      };
    });

  const settings = mergePublicSettings(settingsDoc);

  return (
    <StorefrontShell settings={settings} categories={categories}>
      <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[#475569]">Loading catalog…</div>}>
        <CatalogClient
          categories={categories}
          initialProducts={initialProducts}
          initialPagination={{
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
          }}
          initialFilters={{
            category: categorySlug,
            search,
            sort,
            minPrice,
            maxPrice,
            customizationMode,
            page,
            attrs: attrFilters,
          }}
        />
      </Suspense>
    </StorefrontShell>
  );
}

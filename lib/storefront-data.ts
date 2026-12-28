import { cache } from "react";
import type { Db } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { buildCategorySummary, resolveCustomizationMode } from "@/lib/products";
import { mergePublicSettings } from "@/lib/storefront";
import type { Category, Product, StoreSettings } from "@/lib/types";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";

/** The parts of a category that shop pages send to the browser. */
export function toStorefrontCategory(category: Category): StorefrontCategory {
  return {
    _id: category._id?.toString(),
    name: category.name,
    slug: category.slug,
    description: category.description,
    imageUrl: category.imageUrl,
    customizationMode: category.customizationMode ?? "upload_notes",
    customizationOptional: category.customizationOptional,
    defaultCustomizationPrice: category.defaultCustomizationPrice,
    attributes: category.attributes ?? [],
    sortOrder: category.sortOrder,
    isFeatured: category.isFeatured,
    isActive: category.isActive,
  };
}

/** The parts of a product that shop pages send to the browser. */
export function toStorefrontProduct(
  product: Product,
  category: Category | null | undefined
): StorefrontProduct {
  const mode = resolveCustomizationMode(product, category);
  const summary = category ? buildCategorySummary(category) : null;
  return {
    _id: product._id?.toString(),
    name: product.name,
    slug: product.slug,
    description: product.description || "",
    category: product.category,
    categoryId: product.categoryId?.toString(),
    basePrice: product.basePrice,
    compareAtPrice: product.compareAtPrice,
    customizationPrice: product.customizationPrice ?? 0,
    customizationModeOverride: product.customizationModeOverride ?? null,
    resolvedCustomizationMode: mode,
    attributes: product.attributes ?? {},
    customFields: product.customFields ?? [],
    images: product.images ?? [],
    variants: (product.variants ?? []).map((variant) => ({
      attributes: variant.attributes ?? {},
      size: variant.size ?? "",
      color: variant.color ?? "",
      priceOverride: variant.priceOverride,
      stock: variant.stock ?? 0,
      sku: variant.sku ?? "",
    })),
    allowCustomization: mode !== "none",
    isFeatured: product.isFeatured,
    isActive: product.isActive,
    categorySummary: summary && { ...summary, _id: summary._id?.toString() },
  };
}

/** Finds the category of a product by its ID, or by its slug for older products. */
export function createCategoryLookup(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category._id?.toString(), category]));
  const bySlug = new Map(categories.map((category) => [category.slug, category]));
  return {
    bySlug: (slug: string) => bySlug.get(slug),
    forProduct: (product: Pick<Product, "categoryId" | "category">) =>
      (product.categoryId ? byId.get(product.categoryId.toString()) : undefined) ??
      bySlug.get(product.category),
  };
}

export function findActiveCategories(db: Db): Promise<Category[]> {
  return db
    .collection<Category>("categories")
    .find({ isActive: true })
    .sort({ sortOrder: 1, name: 1 })
    .toArray();
}

/**
 * What every shop page needs for its header and footer. Cached for one request,
 * so a page and its metadata share a single load.
 */
export const loadStorefront = cache(async () => {
  const db = await getDatabase();
  const [settingsDoc, categoryDocs] = await Promise.all([
    db.collection<StoreSettings>("settings").findOne({}),
    findActiveCategories(db),
  ]);
  return {
    db,
    settings: mergePublicSettings(settingsDoc),
    categoryDocs,
    categories: categoryDocs.map(toStorefrontCategory),
  };
});

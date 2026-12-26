import { ObjectId, type Db } from "mongodb";
import { slugify } from "./categories";
import type { Category, CustomizationMode, Product, ProductVariant } from "./types";

export const LOW_STOCK_THRESHOLD_DEFAULT = 5;

export function parseColorOptionName(raw: string): string {
  const idx = raw.indexOf(":");
  return (idx >= 0 ? raw.slice(0, idx) : raw).trim();
}

export function resolveCustomizationMode(
  product: Pick<Product, "customizationModeOverride" | "allowCustomization">,
  category?: Pick<Category, "customizationMode"> | null
): CustomizationMode {
  if (
    product.customizationModeOverride === "none" ||
    product.customizationModeOverride === "upload_notes" ||
    product.customizationModeOverride === "live_preview"
  ) {
    return product.customizationModeOverride;
  }
  if (category?.customizationMode) {
    return category.customizationMode;
  }
  return product.allowCustomization === false ? "none" : "upload_notes";
}

export async function resolveCategoryForProduct(
  db: Db,
  input: { categoryId?: string | ObjectId | null; category?: string | null }
): Promise<Category | null> {
  const categories = db.collection<Category>("categories");

  if (input.categoryId) {
    const idStr = typeof input.categoryId === "string" ? input.categoryId : input.categoryId.toHexString();
    if (ObjectId.isValid(idStr)) {
      const byId = await categories.findOne({ _id: new ObjectId(idStr) });
      if (byId) return byId;
    }
  }

  if (input.category && input.category.trim()) {
    const slug = input.category.trim().toLowerCase();
    return categories.findOne({ slug });
  }

  return null;
}

export async function generateUniqueProductSlug(
  db: Db,
  name: string,
  excludeId?: ObjectId
): Promise<string> {
  const base = slugify(name) || "product";
  let candidate = base;
  let suffix = 2;

  while (true) {
    const query: Record<string, unknown> = { slug: candidate };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const existing = await db.collection("products").findOne(query, { projection: { _id: 1 } });
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export function formatSkuSegment(value: string, maxLen = 4): string {
  const cleaned = parseColorOptionName(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  return cleaned.slice(0, maxLen) || "VAR";
}

export function buildBaseSku(
  productNameOrSlug: string,
  variant: { attributes?: Record<string, string>; size?: string; color?: string }
): string {
  const parts: string[] = [formatSkuSegment(productNameOrSlug, 4)];
  const attrs = variant.attributes ?? {};
  const attrValues = Object.values(attrs).filter((v) => v && v.trim().length > 0);

  if (attrValues.length > 0) {
    for (const val of attrValues.slice(0, 3)) {
      parts.push(formatSkuSegment(val, 4));
    }
  } else {
    if (variant.size && variant.size.trim()) parts.push(formatSkuSegment(variant.size, 4));
    if (variant.color && variant.color.trim()) parts.push(formatSkuSegment(variant.color, 4));
  }

  if (parts.length === 1) {
    parts.push("STD");
  }

  return parts.join("-");
}

export interface RawVariantInput {
  attributes?: Record<string, string>;
  size?: string;
  color?: string;
  priceOverride?: number | null;
  stock: number;
  sku?: string;
}

export interface NormalizeVariantsResult {
  variants: ProductVariant[];
  error?: string;
}

export async function normalizeAndValidateVariants(
  db: Db,
  rawVariants: RawVariantInput[],
  productNameOrSlug: string,
  excludeProductId?: ObjectId
): Promise<NormalizeVariantsResult> {
  if (!rawVariants || rawVariants.length === 0) {
    return { variants: [] };
  }

  const normalized: ProductVariant[] = [];
  const seenInProduct = new Set<string>();
  const explicitSkus: string[] = [];

  // Pre-normalize attributes + legacy size/color fields and collect explicit SKUs
  for (const raw of rawVariants) {
    const attrs: Record<string, string> = {};
    if (raw.attributes) {
      for (const [k, v] of Object.entries(raw.attributes)) {
        const key = k.trim();
        const val = typeof v === "string" ? v.trim() : String(v ?? "").trim();
        if (key && val) attrs[key] = val;
      }
    }

    const sizeKey = Object.keys(attrs).find((k) => k.toLowerCase() === "size");
    const colorKey = Object.keys(attrs).find((k) => k.toLowerCase() === "color" || k.toLowerCase() === "color-finish");

    const size = (sizeKey ? attrs[sizeKey] : raw.size?.trim()) || "";
    const colorRaw = (colorKey ? attrs[colorKey] : raw.color?.trim()) || "";
    const color = colorRaw ? parseColorOptionName(colorRaw) : "";

    if (size && !sizeKey && raw.size?.trim()) {
      // keep legacy size without forcing attribute key unless already present
    }
    if (colorRaw && !colorKey && raw.color?.trim()) {
      // keep legacy color without forcing attribute key unless already present
    }

    const rawSku = raw.sku?.trim().toUpperCase() || "";
    if (rawSku) {
      if (seenInProduct.has(rawSku)) {
        return {
          variants: [],
          error: `Duplicate SKU "${rawSku}" appears more than once in this product's variants.`,
        };
      }
      seenInProduct.add(rawSku);
      explicitSkus.push(rawSku);
    }

    const variant: ProductVariant = {
      attributes: attrs,
      size,
      color,
      stock: Number.isFinite(raw.stock) ? Math.max(0, Math.floor(raw.stock)) : 0,
      sku: rawSku,
    };

    if (raw.priceOverride !== undefined && raw.priceOverride !== null && raw.priceOverride > 0) {
      variant.priceOverride = raw.priceOverride;
    }

    normalized.push(variant);
  }

  // Check explicit SKUs against other products in DB
  if (explicitSkus.length > 0) {
    const query: Record<string, unknown> = {
      "variants.sku": { $in: explicitSkus },
    };
    if (excludeProductId) {
      query._id = { $ne: excludeProductId };
    }

    const conflicts = await db
      .collection<Product>("products")
      .find(query, { projection: { name: 1, "variants.sku": 1 } })
      .toArray();

    for (const conflict of conflicts) {
      for (const v of conflict.variants ?? []) {
        const skuUpper = (v.sku || "").trim().toUpperCase();
        if (explicitSkus.includes(skuUpper)) {
          return {
            variants: [],
            error: `SKU "${skuUpper}" is already used by another product ("${conflict.name}").`,
          };
        }
      }
    }
  }

  // Load existing SKUs used across the catalog to avoid collisions when auto-generating
  const existingSkuQuery: Record<string, unknown> = { "variants.sku": { $exists: true, $ne: "" } };
  if (excludeProductId) {
    existingSkuQuery._id = { $ne: excludeProductId };
  }
  const existingDocs = await db
    .collection<Product>("products")
    .find(existingSkuQuery, { projection: { "variants.sku": 1 } })
    .toArray();

  const reservedSkus = new Set<string>(seenInProduct);
  for (const doc of existingDocs) {
    for (const v of doc.variants ?? []) {
      if (v.sku) reservedSkus.add(v.sku.trim().toUpperCase());
    }
  }

  // Auto-generate missing SKUs
  for (const variant of normalized) {
    if (variant.sku) continue;
    const base = buildBaseSku(productNameOrSlug, variant);
    let candidate = base;
    let counter = 2;
    while (reservedSkus.has(candidate)) {
      candidate = `${base}-${counter}`;
      counter += 1;
    }
    variant.sku = candidate;
    reservedSkus.add(candidate);
  }

  return { variants: normalized };
}

export function extractAttributeFilters(searchParams: URLSearchParams): Record<string, string[]> {
  const filters: Record<string, string[]> = {};

  for (const [key, value] of searchParams.entries()) {
    if (!key.startsWith("attr.")) continue;
    const attrKey = key.slice(5).trim();
    if (!attrKey) continue;
    const values = value
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (values.length === 0) continue;
    filters[attrKey] = [...(filters[attrKey] ?? []), ...values];
  }

  return filters;
}

export function productMatchesAttributeFilters(
  product: Product,
  attrFilters: Record<string, string[]>
): boolean {
  const entries = Object.entries(attrFilters);
  if (entries.length === 0) return true;

  for (const [key, allowedValues] of entries) {
    const allowedLower = allowedValues.map((v) => v.toLowerCase());
    const keyLower = key.toLowerCase();

    // Check product-level spec attributes
    let matched = false;
    if (product.attributes) {
      const matchedKey = Object.keys(product.attributes).find((k) => k.toLowerCase() === keyLower);
      if (matchedKey !== undefined) {
        const val = String(product.attributes[matchedKey] ?? "").trim().toLowerCase();
        if (val && allowedLower.includes(val)) {
          matched = true;
        }
      }
    }

    // Check variant-level attributes (and legacy size/color)
    if (!matched && Array.isArray(product.variants)) {
      for (const variant of product.variants) {
        if (variant.attributes) {
          const matchedKey = Object.keys(variant.attributes).find((k) => k.toLowerCase() === keyLower);
          if (matchedKey !== undefined) {
            const rawVal = String(variant.attributes[matchedKey] ?? "").trim();
            const valLower = rawVal.toLowerCase();
            const nameOnlyLower = parseColorOptionName(rawVal).toLowerCase();
            if (allowedLower.includes(valLower) || allowedLower.includes(nameOnlyLower)) {
              matched = true;
              break;
            }
          }
        }
        if (keyLower === "size" && variant.size && allowedLower.includes(variant.size.trim().toLowerCase())) {
          matched = true;
          break;
        }
        if (keyLower === "color" && variant.color) {
          const cLower = parseColorOptionName(variant.color).toLowerCase();
          if (allowedLower.includes(cLower) || allowedLower.includes(variant.color.trim().toLowerCase())) {
            matched = true;
            break;
          }
        }
      }
    }

    if (!matched) return false;
  }

  return true;
}

export function buildCategorySummary(category: Category) {
  return {
    _id: category._id,
    name: category.name,
    slug: category.slug,
    customizationMode: category.customizationMode,
    customizationOptional: category.customizationOptional,
    defaultCustomizationPrice: category.defaultCustomizationPrice,
    previewTemplates: category.previewTemplates ?? [],
    attributes: category.attributes ?? [],
  };
}

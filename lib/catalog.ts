import type { Db } from "mongodb";
import {
  extractAttributeFilters,
  productMatchesAttributeFilters,
  resolveCustomizationMode,
} from "@/lib/products";
import { containsText, getPaging } from "@/lib/search";
import { createCategoryLookup } from "@/lib/storefront-data";
import type { Category, Product } from "@/lib/types";

const SORTS: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  price_asc: { basePrice: 1, createdAt: -1 },
  price_desc: { basePrice: -1, createdAt: -1 },
  name_asc: { name: 1 },
};

/** The one place that turns catalog filters into a product list, for the page and the API. */
export async function searchCatalog(
  db: Db,
  params: URLSearchParams,
  categories: Category[],
  pageSize?: number
) {
  const get = (name: string) => params.get(name)?.trim() || "";
  const lookup = createCategoryLookup(categories);
  const paging = getPaging(params);
  const { page } = paging;
  const limit = pageSize ?? paging.limit;
  const skip = (page - 1) * limit;

  const conditions: Record<string, unknown>[] = [{ isActive: true }];

  const categorySlug = get("category");
  if (categorySlug) {
    const categoryId = lookup.bySlug(categorySlug)?._id;
    conditions.push(
      categoryId ? { $or: [{ category: categorySlug }, { categoryId }] } : { category: categorySlug }
    );
  }
  if (get("featured") === "true") conditions.push({ isFeatured: true });
  if (get("customizable") === "true") conditions.push({ allowCustomization: true });

  const minPrice = Number.parseFloat(get("minPrice"));
  const maxPrice = Number.parseFloat(get("maxPrice"));
  if (Number.isFinite(minPrice)) conditions.push({ basePrice: { $gte: minPrice } });
  if (Number.isFinite(maxPrice)) conditions.push({ basePrice: { $lte: maxPrice } });

  const search = get("search");
  if (search) {
    const text = containsText(search);
    conditions.push({
      $or: [{ name: text }, { description: text }, { category: text }, { "variants.sku": text }],
    });
  }

  const query = { $and: conditions };
  const collection = db.collection<Product>("products");
  const cursor = collection.find(query).sort(SORTS[get("sort")] ?? SORTS.newest);
  const withCategory = (product: Product) => ({ product, category: lookup.forProduct(product) });

  // These two filters need category data, so they run in memory. Every other
  // request loads only its own page from the database.
  const customizationMode = get("customizationMode");
  const attrFilters = extractAttributeFilters(params);
  let items: Array<ReturnType<typeof withCategory>>;
  let total: number;
  if (customizationMode || Object.keys(attrFilters).length > 0) {
    const matches = (await cursor.toArray())
      .map(withCategory)
      .filter(
        ({ product, category }) =>
          (!customizationMode ||
            resolveCustomizationMode(product, category) === customizationMode) &&
          productMatchesAttributeFilters(product, attrFilters)
      );
    total = matches.length;
    items = matches.slice(skip, skip + limit);
  } else {
    const [products, count] = await Promise.all([
      cursor.skip(skip).limit(limit).toArray(),
      collection.countDocuments(query),
    ]);
    total = count;
    items = products.map(withCategory);
  }

  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

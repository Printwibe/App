import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { containsText, getPaging } from "@/lib/search";
import {
  buildCategorySummary,
  extractAttributeFilters,
  productMatchesAttributeFilters,
  resolveCustomizationMode,
} from "@/lib/products";
import type { Category, Product } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const categorySlug = searchParams.get("category")?.trim();
    const customizable = searchParams.get("customizable");
    const customizationModeParam = searchParams.get("customizationMode")?.trim();
    const featured = searchParams.get("featured");
    const search = searchParams.get("search")?.trim();
    const minPriceParam = searchParams.get("minPrice");
    const maxPriceParam = searchParams.get("maxPrice");
    const sort = searchParams.get("sort") || "newest";
    const { page, limit, skip } = getPaging(searchParams);
    const attrFilters = extractAttributeFilters(searchParams);

    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");
    const categories = await db.collection<Category>("categories").find({}).toArray();

    const catById = new Map<string, Category>();
    const catBySlug = new Map<string, Category>();
    for (const c of categories) {
      if (c._id) catById.set(c._id.toHexString(), c);
      catBySlug.set(c.slug, c);
    }

    const query: Record<string, unknown> = { isActive: true };

    if (categorySlug) {
      const matchedCat = catBySlug.get(categorySlug);
      if (matchedCat?._id) {
        query.$or = [{ category: categorySlug }, { categoryId: matchedCat._id }];
      } else {
        query.category = categorySlug;
      }
    }

    if (featured === "true") {
      query.isFeatured = true;
    }

    if (customizable === "true") {
      query.allowCustomization = true;
    }

    const minPrice = minPriceParam !== null ? Number.parseFloat(minPriceParam) : Number.NaN;
    const maxPrice = maxPriceParam !== null ? Number.parseFloat(maxPriceParam) : Number.NaN;
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      const priceQuery: Record<string, number> = {};
      if (Number.isFinite(minPrice)) priceQuery.$gte = minPrice;
      if (Number.isFinite(maxPrice)) priceQuery.$lte = maxPrice;
      query.basePrice = priceQuery;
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
    const filterInMemory = Boolean(customizationModeParam) || Object.keys(attrFilters).length > 0;
    const cursor = productsCollection.find(query).sort(sortSpec);
    const candidates = await (filterInMemory ? cursor : cursor.skip(skip).limit(limit)).toArray();

    const filtered = candidates
      .map((product) => {
        const cat =
          (product.categoryId ? catById.get(product.categoryId.toHexString()) : undefined) ??
          catBySlug.get(product.category);
        const resolvedCustomizationMode = resolveCustomizationMode(product, cat);
        return { product, cat, resolvedCustomizationMode };
      })
      .filter(({ product, resolvedCustomizationMode }) => {
        if (customizationModeParam && resolvedCustomizationMode !== customizationModeParam) {
          return false;
        }
        if (!productMatchesAttributeFilters(product, attrFilters)) {
          return false;
        }
        return true;
      });

    const total = filterInMemory ? filtered.length : await productsCollection.countDocuments(query);
    const pageItems = filterInMemory ? filtered.slice(skip, skip + limit) : filtered;
    const paged = pageItems.map(({ product, cat, resolvedCustomizationMode }) => ({
      ...product,
      resolvedCustomizationMode,
      categorySummary: cat ? buildCategorySummary(cat) : null,
    }));

    const response = NextResponse.json({
      products: paged,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });

    response.headers.set(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300"
    );

    return response;
  } catch (error) {
    console.error("Products fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { searchCatalog } from "@/lib/catalog";
import { getDatabase } from "@/lib/mongodb";
import { buildCategorySummary, resolveCustomizationMode } from "@/lib/products";
import type { Category } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase();
    const categories = await db.collection<Category>("categories").find({}).toArray();
    const { items, pagination } = await searchCatalog(
      db,
      new URL(request.url).searchParams,
      categories
    );

    return NextResponse.json(
      {
        products: items.map(({ product, category }) => ({
          ...product,
          resolvedCustomizationMode: resolveCustomizationMode(product, category),
          categorySummary: category ? buildCategorySummary(category) : null,
        })),
        pagination,
      },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
    );
  } catch (error) {
    console.error("Products fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

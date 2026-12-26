import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { countProductsInCategory } from "@/lib/categories";
import type { Category } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase();
    const featuredParam = request.nextUrl.searchParams.get("featured");
    const filter: Record<string, unknown> = { isActive: true };

    if (featuredParam === "true") {
      filter.isFeatured = true;
    }

    const categories = await db
      .collection<Category>("categories")
      .find(filter)
      .sort({ sortOrder: 1, name: 1 })
      .toArray();

    const withCounts = await Promise.all(
      categories.map(async (cat) => ({
        ...cat,
        productCount: cat._id ? await countProductsInCategory(db, cat._id, cat.slug, true) : 0,
      }))
    );

    return NextResponse.json({ categories: withCounts });
  } catch (error) {
    console.error("Public categories fetch error:", error);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { countProductsInCategory } from "@/lib/categories";
import type { Category } from "@/lib/types";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const db = await getDatabase();

    const category = await db
      .collection<Category>("categories")
      .findOne({ slug, isActive: true });

    if (!category) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const productCount = category._id
      ? await countProductsInCategory(db, category._id, category.slug, true)
      : 0;

    return NextResponse.json({ category: { ...category, productCount } });
  } catch (error) {
    console.error("Public category detail fetch error:", error);
    return NextResponse.json({ error: "Failed to load category" }, { status: 500 });
  }
}

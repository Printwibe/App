import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import {
  buildCategorySummary,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import type { Product } from "@/lib/types";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;

    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");

    const product = await productsCollection.findOne({ slug, isActive: true });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const categoryDoc = await resolveCategoryForProduct(db, {
      categoryId: product.categoryId,
      category: product.category,
    });
    const resolvedCustomizationMode = resolveCustomizationMode(product, categoryDoc);

    return NextResponse.json({
      product: {
        ...product,
        resolvedCustomizationMode,
      },
      category: categoryDoc ? buildCategorySummary(categoryDoc) : null,
      resolvedCustomizationMode,
    });
  } catch (error) {
    console.error("Product fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

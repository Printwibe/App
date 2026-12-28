import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { ensureIndexes, isDuplicate } from "@/lib/indexes";
import { requireAdmin } from "@/lib/admin-auth";
import { createCategorySchema } from "@/lib/validations";
import {
  countProductsInCategory,
  generateUniqueCategorySlug,
  normalizeCategoryAttributes,
  normalizePreviewTemplates,
} from "@/lib/categories";
import type { Category } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const categories = await db
      .collection<Category>("categories")
      .find({})
      .sort({ sortOrder: 1, name: 1 })
      .toArray();

    const withCounts = await Promise.all(
      categories.map(async (cat) => ({
        ...cat,
        productCount: cat._id ? await countProductsInCategory(db, cat._id, cat.slug, false) : 0,
      }))
    );

    return NextResponse.json({ categories: withCounts });
  } catch (error) {
    console.error("Admin categories fetch error:", error);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await request.json();
    const parsed = createCategorySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await getDatabase();
    const categoriesCol = db.collection<Category>("categories");

    const slug = await generateUniqueCategorySlug(db, data.name);

    let sortOrder = data.sortOrder;
    if (sortOrder === undefined) {
      const last = await categoriesCol
        .find({})
        .sort({ sortOrder: -1 })
        .limit(1)
        .project({ sortOrder: 1 })
        .toArray();
      sortOrder = typeof last[0]?.sortOrder === "number" ? last[0].sortOrder + 1 : 0;
    }

    const now = new Date();
    const newCategory: Category = {
      name: data.name,
      slug,
      description: data.description,
      imageUrl: data.imageUrl,
      customizationMode: data.customizationMode,
      customizationOptional: data.customizationOptional,
      defaultCustomizationPrice: data.defaultCustomizationPrice,
      previewTemplates: normalizePreviewTemplates(data.previewTemplates),
      attributes: normalizeCategoryAttributes(data.attributes),
      sortOrder,
      isFeatured: data.isFeatured,
      isActive: data.isActive,
      createdAt: now,
      updatedAt: now,
    };

    await ensureIndexes(db);
    const result = await categoriesCol.insertOne(newCategory);

    return NextResponse.json(
      {
        message: "Category created successfully",
        category: { ...newCategory, _id: result.insertedId, productCount: 0 },
      },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicate(error, "slug")) {
      return NextResponse.json(
        { error: "A category with this name already exists. Please try again." },
        { status: 409 }
      );
    }
    console.error("Admin category create error:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}

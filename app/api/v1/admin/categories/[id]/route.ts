import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { updateCategorySchema } from "@/lib/validations";
import {
  countProductsInCategory,
  normalizeCategoryAttributes,
  normalizePreviewTemplates,
  preserveRemovedAttributes,
} from "@/lib/categories";
import type { Category } from "@/lib/types";

function requireAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid category ID" }, { status: 400 });
    }

    const db = await getDatabase();
    const category = await db
      .collection<Category>("categories")
      .findOne({ _id: new ObjectId(id) });

    if (!category) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const productCount = await countProductsInCategory(db, category._id!, category.slug, false);

    return NextResponse.json({ category: { ...category, productCount } });
  } catch (error) {
    console.error("Admin category fetch error:", error);
    return NextResponse.json({ error: "Failed to load category" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid category ID" }, { status: 400 });
    }

    const rawBody = await request.json();
    const parsed = updateCategorySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category data" },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const categoriesCol = db.collection<Category>("categories");
    const objectId = new ObjectId(id);
    const existing = await categoriesCol.findOne({ _id: objectId });

    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const data = parsed.data;
    const updates: Partial<Category> = { updatedAt: new Date() };

    // Intentionally never update `slug` so category URLs remain immutable.
    if (data.name !== undefined) updates.name = data.name;
    if (data.description !== undefined) updates.description = data.description;
    if (data.imageUrl !== undefined) updates.imageUrl = data.imageUrl;
    if (data.customizationMode !== undefined) updates.customizationMode = data.customizationMode;
    if (data.customizationOptional !== undefined) {
      updates.customizationOptional = data.customizationOptional;
    }
    if (data.defaultCustomizationPrice !== undefined) {
      updates.defaultCustomizationPrice = data.defaultCustomizationPrice;
    }
    if (data.sortOrder !== undefined) updates.sortOrder = data.sortOrder;
    if (data.isFeatured !== undefined) updates.isFeatured = data.isFeatured;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    if (data.previewTemplates !== undefined) {
      updates.previewTemplates = normalizePreviewTemplates(data.previewTemplates);
    }

    let preservedProducts = 0;
    if (data.attributes !== undefined) {
      const normalizedAttrs = normalizeCategoryAttributes(data.attributes);
      preservedProducts = await preserveRemovedAttributes(
        db,
        objectId,
        existing.slug,
        existing.attributes ?? [],
        normalizedAttrs
      );
      updates.attributes = normalizedAttrs;
    }

    const updated = await categoriesCol.findOneAndUpdate(
      { _id: objectId },
      { $set: updates },
      { returnDocument: "after" }
    );

    const productCount = await countProductsInCategory(db, objectId, existing.slug, false);

    return NextResponse.json({
      message: "Category updated successfully",
      preservedProducts,
      category: { ...updated, productCount },
    });
  } catch (error) {
    console.error("Admin category update error:", error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid category ID" }, { status: 400 });
    }

    const db = await getDatabase();
    const categoriesCol = db.collection<Category>("categories");
    const objectId = new ObjectId(id);
    const existing = await categoriesCol.findOne({ _id: objectId });

    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const productCount = await countProductsInCategory(db, objectId, existing.slug, false);
    if (productCount > 0) {
      const plural = productCount === 1 ? "product still uses" : "products still use";
      return NextResponse.json(
        {
          error: `Cannot delete "${existing.name}" because ${productCount} ${plural} it. Hide this category or move those products to another category first.`,
          productCount,
        },
        { status: 409 }
      );
    }

    await categoriesCol.deleteOne({ _id: objectId });

    return NextResponse.json({ message: "Category deleted successfully" });
  } catch (error) {
    console.error("Admin category delete error:", error);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}

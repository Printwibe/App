import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { ensureIndexes, isDuplicate } from "@/lib/indexes";
import { requireAdmin } from "@/lib/admin-auth";
import {
  generateUniqueProductSlug,
  normalizeAndValidateVariants,
} from "@/lib/products";
import type { Product } from "@/lib/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");
    const source = await productsCollection.findOne({ _id: new ObjectId(id) });

    if (!source) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const copyName = `${source.name} (Copy)`;
    const copySlug = await generateUniqueProductSlug(db, `${source.slug}-copy`);

    // Strip SKUs so every duplicated variant gets a fresh unique SKU
    const draftVariants = (source.variants ?? []).map((variant) => ({
      attributes: variant.attributes ? { ...variant.attributes } : {},
      size: variant.size ?? "",
      color: variant.color ?? "",
      priceOverride: variant.priceOverride ?? null,
      stock: variant.stock ?? 0,
      sku: "",
    }));

    const variantResult = await normalizeAndValidateVariants(db, draftVariants, copySlug);
    if (variantResult.error) {
      return NextResponse.json({ error: variantResult.error }, { status: 409 });
    }

    const now = new Date();
    const duplicateDoc: Product = {
      name: copyName,
      slug: copySlug,
      description: source.description ?? "",
      ...(source.categoryId ? { categoryId: source.categoryId } : {}),
      category: source.category,
      basePrice: source.basePrice,
      ...(source.compareAtPrice !== undefined ? { compareAtPrice: source.compareAtPrice } : {}),
      customizationPrice: source.customizationPrice ?? 0,
      ...(source.customizationModeOverride !== undefined
        ? { customizationModeOverride: source.customizationModeOverride }
        : {}),
      attributes: source.attributes ? { ...source.attributes } : {},
      customFields: Array.isArray(source.customFields)
        ? source.customFields.map((f) => ({ label: f.label, value: f.value }))
        : [],
      images: Array.isArray(source.images) ? [...source.images] : [],
      variants: variantResult.variants,
      allowCustomization: source.allowCustomization ?? true,
      isFeatured: false,
      isActive: false, // Always created as an editable draft
      createdAt: now,
      updatedAt: now,
    };

    await ensureIndexes(db);
    const result = await productsCollection.insertOne(duplicateDoc);

    return NextResponse.json(
      {
        message: "Product duplicated as draft",
        productId: result.insertedId,
        product: { ...duplicateDoc, _id: result.insertedId },
      },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicate(error, "slug")) {
      return NextResponse.json(
        { error: "A product with this URL slug already exists. Please try again." },
        { status: 409 }
      );
    }
    console.error("Admin product duplicate error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

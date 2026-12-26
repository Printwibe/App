import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { del } from "@vercel/blob";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { updateProductSchema } from "@/lib/validations";
import {
  buildCategorySummary,
  normalizeAndValidateVariants,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import type { Product } from "@/lib/types";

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
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const db = await getDatabase();
    const product = await db.collection<Product>("products").findOne({
      _id: new ObjectId(id),
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const categoryDoc = await resolveCategoryForProduct(db, {
      categoryId: product.categoryId,
      category: product.category,
    });
    const resolvedCustomizationMode = resolveCustomizationMode(product, categoryDoc);

    return NextResponse.json({
      product: { ...product, resolvedCustomizationMode },
      category: categoryDoc ? buildCategorySummary(categoryDoc) : null,
      resolvedCustomizationMode,
    });
  } catch (error) {
    console.error("Admin product fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function handleUpdate(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const rawBody = await request.json();
    const parsed = updateProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid product update",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");
    const productObjectId = new ObjectId(id);

    const existingProduct = await productsCollection.findOne({ _id: productObjectId });
    if (!existingProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const setFields: Record<string, unknown> = { updatedAt: new Date() };
    const unsetFields: Record<string, ""> = {};

    // Category resolution & slug sync
    let targetCategory = await resolveCategoryForProduct(db, {
      categoryId: data.categoryId ?? existingProduct.categoryId,
      category: data.category ?? existingProduct.category,
    });

    if (data.categoryId !== undefined) {
      if (data.categoryId && !ObjectId.isValid(data.categoryId)) {
        return NextResponse.json({ error: "Invalid category ID" }, { status: 400 });
      }
      if (data.categoryId) {
        const resolved = await resolveCategoryForProduct(db, { categoryId: data.categoryId });
        if (!resolved) {
          return NextResponse.json({ error: "Selected category was not found." }, { status: 404 });
        }
        targetCategory = resolved;
        setFields.categoryId = resolved._id;
        setFields.category = resolved.slug;
      }
    } else if (data.category !== undefined) {
      setFields.category = targetCategory?.slug ?? data.category;
      if (targetCategory?._id) {
        setFields.categoryId = targetCategory._id;
      }
    }

    // Slug uniqueness if updated
    if (data.slug !== undefined && data.slug !== existingProduct.slug) {
      const slugConflict = await productsCollection.findOne(
        { slug: data.slug, _id: { $ne: productObjectId } },
        { projection: { _id: 1 } }
      );
      if (slugConflict) {
        return NextResponse.json(
          { error: `A product with URL slug "${data.slug}" already exists.` },
          { status: 409 }
        );
      }
      setFields.slug = data.slug;
    }

    if (data.name !== undefined) setFields.name = data.name;
    if (data.description !== undefined) setFields.description = data.description;
    if (data.basePrice !== undefined) setFields.basePrice = data.basePrice;
    if (data.compareAtPrice !== undefined) {
      if (data.compareAtPrice === null) {
        unsetFields.compareAtPrice = "";
      } else {
        setFields.compareAtPrice = data.compareAtPrice;
      }
    }
    if (data.customizationPrice !== undefined) setFields.customizationPrice = data.customizationPrice;
    if (data.attributes !== undefined) setFields.attributes = data.attributes;
    if (data.customFields !== undefined) {
      setFields.customFields = data.customFields.filter((f) => f.label.trim().length > 0);
    }
    if (data.images !== undefined) setFields.images = data.images;
    if (data.isFeatured !== undefined) setFields.isFeatured = data.isFeatured;
    if (data.isActive !== undefined) setFields.isActive = data.isActive;

    // Variants validation & SKU uniqueness
    if (data.variants !== undefined) {
      const slugForSku = (setFields.slug as string) ?? existingProduct.slug ?? existingProduct.name;
      const variantResult = await normalizeAndValidateVariants(
        db,
        data.variants,
        slugForSku,
        productObjectId
      );
      if (variantResult.error) {
        return NextResponse.json({ error: variantResult.error }, { status: 409 });
      }
      setFields.variants = variantResult.variants;
    }

    // Customization mode override & derived allowCustomization
    const nextOverride =
      data.customizationModeOverride !== undefined
        ? data.customizationModeOverride
        : existingProduct.customizationModeOverride;

    if (data.customizationModeOverride !== undefined) {
      setFields.customizationModeOverride = data.customizationModeOverride;
    }

    const resolvedCustomizationMode = resolveCustomizationMode(
      {
        customizationModeOverride: nextOverride,
        allowCustomization: data.allowCustomization ?? existingProduct.allowCustomization,
      },
      targetCategory
    );
    setFields.allowCustomization = resolvedCustomizationMode !== "none";

    const updateOp: Record<string, unknown> = { $set: setFields };
    if (Object.keys(unsetFields).length > 0) {
      updateOp.$unset = unsetFields;
    }

    const updatedProduct = await productsCollection.findOneAndUpdate(
      { _id: productObjectId },
      updateOp,
      { returnDocument: "after" }
    );

    // Clean up removed Vercel Blob images
    if (existingProduct.images && data.images && process.env.BLOB_READ_WRITE_TOKEN) {
      const removedImages = existingProduct.images.filter(
        (oldUrl: string) => !data.images!.includes(oldUrl)
      );
      const blobUrls = removedImages.filter(
        (url: string) =>
          url.includes("blob.vercel-storage.com") ||
          url.includes("public.blob.vercel-storage.com")
      );
      if (blobUrls.length > 0) {
        try {
          await Promise.all(
            blobUrls.map((url: string) =>
              del(url, { token: process.env.BLOB_READ_WRITE_TOKEN })
            )
          );
        } catch (blobError) {
          console.error("Warning: Failed to delete some images from Vercel Blob:", blobError);
        }
      }
    }

    return NextResponse.json({
      message: "Product updated successfully",
      product: updatedProduct ? { ...updatedProduct, resolvedCustomizationMode } : null,
      resolvedCustomizationMode,
    });
  } catch (error) {
    console.error("Admin product update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export const PUT = handleUpdate;
export const PATCH = handleUpdate;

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
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const db = await getDatabase();
    const productObjectId = new ObjectId(id);

    const product = await db.collection<Product>("products").findOne({ _id: productObjectId });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await db.collection<Product>("products").deleteOne({ _id: productObjectId });

    if (product.images && product.images.length > 0 && process.env.BLOB_READ_WRITE_TOKEN) {
      const blobUrls = product.images.filter(
        (url) =>
          url.includes("blob.vercel-storage.com") ||
          url.includes("public.blob.vercel-storage.com")
      );
      if (blobUrls.length > 0) {
        try {
          await Promise.all(
            blobUrls.map((url) =>
              del(url, { token: process.env.BLOB_READ_WRITE_TOKEN })
            )
          );
        } catch (blobError) {
          console.error("Warning: Failed to delete some images from Vercel Blob:", blobError);
        }
      }
    }

    return NextResponse.json({ message: "Product deleted successfully" });
  } catch (error) {
    console.error("Admin product delete error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

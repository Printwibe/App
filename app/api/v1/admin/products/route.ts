import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { ensureIndexes, isDuplicate } from "@/lib/indexes";
import { containsText, getPaging } from "@/lib/search";
import { requireAdmin } from "@/lib/admin-auth";
import { createProductSchema } from "@/lib/validations";
import {
  generateUniqueProductSlug,
  normalizeAndValidateVariants,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import type { Category, Product } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const categoryParam = searchParams.get("category")?.trim();
    const activeParam = searchParams.get("active");
    const limitParam = searchParams.get("limit");

    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");
    const [categories, settingsDoc] = await Promise.all([
      db.collection<Category>("categories").find({}).toArray(),
      db.collection<{ lowStockThreshold?: number }>("settings").findOne(
        {},
        { projection: { lowStockThreshold: 1 } }
      ),
    ]);
    const lowStockThreshold =
      typeof settingsDoc?.lowStockThreshold === "number" &&
      Number.isFinite(settingsDoc.lowStockThreshold) &&
      settingsDoc.lowStockThreshold >= 0
        ? Math.floor(settingsDoc.lowStockThreshold)
        : 5;

    const catById = new Map<string, Category>();
    const catBySlug = new Map<string, Category>();
    for (const c of categories) {
      if (c._id) catById.set(c._id.toHexString(), c);
      catBySlug.set(c.slug, c);
    }

    const query: Record<string, unknown> = {};

    if (categoryParam && categoryParam !== "all") {
      const orClauses: Record<string, unknown>[] = [{ category: categoryParam }];
      if (ObjectId.isValid(categoryParam)) {
        orClauses.push({ categoryId: new ObjectId(categoryParam) });
      } else {
        const matchedCat = catBySlug.get(categoryParam);
        if (matchedCat?._id) {
          orClauses.push({ categoryId: matchedCat._id });
        }
      }
      query.$or = orClauses;
    }

    if (activeParam === "true") {
      query.isActive = true;
    } else if (activeParam === "false") {
      query.isActive = false;
    }

    if (search) {
      const searchClauses = [
        { name: containsText(search) },
        { slug: containsText(search) },
        { "variants.sku": containsText(search) },
      ];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchClauses }];
        delete query.$or;
      } else {
        query.$or = searchClauses;
      }
    }

    const total = await productsCollection.countDocuments(query);
    let cursor = productsCollection.find(query).sort({ createdAt: -1 });

    // Without a limit the admin product list shows everything.
    const { page, limit: pageSize, skip } = getPaging(searchParams);
    const limit = limitParam ? pageSize : 0;
    if (limit > 0) {
      cursor = cursor.skip(skip).limit(limit);
    }

    const rawProducts = await cursor.toArray();

    const products = rawProducts.map((product) => {
      const cat =
        (product.categoryId ? catById.get(product.categoryId.toHexString()) : undefined) ??
        catBySlug.get(product.category);
      const resolvedCustomizationMode = resolveCustomizationMode(product, cat);

      return {
        ...product,
        categoryName: cat?.name ?? product.category,
        categorySlug: cat?.slug ?? product.category,
        resolvedCustomizationMode,
      };
    });

    return NextResponse.json({
      products,
      lowStockThreshold,
      pagination: {
        total,
        page,
        limit: limit > 0 ? limit : total,
        pages: limit > 0 ? Math.max(1, Math.ceil(total / limit)) : 1,
      },
    });
  } catch (error) {
    console.error("Admin products fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await request.json();
    const parsed = createProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid product details",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await getDatabase();
    const productsCollection = db.collection<Product>("products");

    if (!data.categoryId && !data.category) {
      return NextResponse.json(
        { error: "Please select a category for this product." },
        { status: 400 }
      );
    }

    if (data.categoryId && !ObjectId.isValid(data.categoryId)) {
      return NextResponse.json(
        { error: "Invalid category ID." },
        { status: 400 }
      );
    }

    const categoryDoc = await resolveCategoryForProduct(db, {
      categoryId: data.categoryId,
      category: data.category,
    });

    if (data.categoryId && !categoryDoc) {
      return NextResponse.json(
        { error: "Selected category was not found." },
        { status: 404 }
      );
    }

    const categorySlug = categoryDoc?.slug ?? data.category!.trim().toLowerCase();

    let slug: string;
    if (data.slug && data.slug.length > 0) {
      const existing = await productsCollection.findOne({ slug: data.slug }, { projection: { _id: 1 } });
      if (existing) {
        return NextResponse.json(
          { error: `A product with URL slug "${data.slug}" already exists.` },
          { status: 409 }
        );
      }
      slug = data.slug;
    } else {
      slug = await generateUniqueProductSlug(db, data.name);
    }

    const variantResult = await normalizeAndValidateVariants(db, data.variants ?? [], slug);
    if (variantResult.error) {
      return NextResponse.json({ error: variantResult.error }, { status: 409 });
    }

    const resolvedMode = resolveCustomizationMode(
      {
        customizationModeOverride: data.customizationModeOverride ?? null,
        allowCustomization: data.allowCustomization ?? true,
      },
      categoryDoc
    );

    const now = new Date();
    const newProduct: Product = {
      name: data.name,
      slug,
      description: data.description ?? "",
      ...(categoryDoc?._id ? { categoryId: categoryDoc._id } : {}),
      category: categorySlug,
      basePrice: data.basePrice,
      ...(data.compareAtPrice !== undefined && data.compareAtPrice !== null
        ? { compareAtPrice: data.compareAtPrice }
        : {}),
      customizationPrice: data.customizationPrice ?? 0,
      ...(data.customizationModeOverride !== undefined
        ? { customizationModeOverride: data.customizationModeOverride }
        : {}),
      attributes: data.attributes ?? {},
      customFields: (data.customFields ?? []).filter((f) => f.label.trim().length > 0),
      images: data.images ?? [],
      variants: variantResult.variants,
      allowCustomization: resolvedMode !== "none",
      isFeatured: data.isFeatured ?? false,
      isActive: data.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };

    await ensureIndexes(db);
    const result = await productsCollection.insertOne(newProduct);
    const createdProduct = { ...newProduct, _id: result.insertedId };

    return NextResponse.json(
      {
        message: "Product created successfully",
        productId: result.insertedId,
        product: createdProduct,
        resolvedCustomizationMode: resolvedMode,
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
    console.error("Admin product create error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import {
  buildCategorySummary,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import { mergePublicSettings } from "@/lib/storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CustomizerClient } from "@/components/storefront/customizer-client";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";
import type { Cart, Category, Product } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

export const dynamic = "force-dynamic";

interface CustomizePageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return raw[0] ?? "";
  return raw ?? "";
}

export async function generateMetadata({ params }: CustomizePageProps): Promise<Metadata> {
  const { slug } = await params;
  const db = await getDatabase();
  const product = await db.collection<Product>("products").findOne({ slug, isActive: true });
  return {
    title: product ? `Customize ${product.name} | PrintWibe` : "Customize Product | PrintWibe",
    description: product
      ? `Upload your design and customize ${product.name} with PrintWibe.`
      : "Customize your PrintWibe product online.",
  };
}

export default async function CustomizePage({ params, searchParams }: CustomizePageProps) {
  const { slug } = await params;
  const rawQuery = await searchParams;
  const initialSku = getParam(rawQuery.sku).trim() || undefined;
  const rawEditIndex = getParam(rawQuery.editIndex).trim();
  const parsedEditIndex =
    rawEditIndex !== "" && Number.isFinite(Number(rawEditIndex))
      ? Number.parseInt(rawEditIndex, 10)
      : null;

  const db = await getDatabase();
  const [settingsDoc, rawCategories, product] = await Promise.all([
    db.collection<StoreSettings>("settings").findOne({}),
    db
      .collection<Category>("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
    db.collection<Product>("products").findOne({ slug, isActive: true }),
  ]);

  if (!product) {
    notFound();
  }

  let initialCustomization: Record<string, unknown> | null = null;
  if (parsedEditIndex !== null && parsedEditIndex >= 0) {
    const user = await getCurrentUser();
    if (user?._id) {
      const cart = await db.collection<Cart>("carts").findOne({ userId: user._id });
      const editItem = cart?.items?.[parsedEditIndex];
      if (
        editItem &&
        editItem.productId?.toString() === product._id?.toString() &&
        editItem.customizationData
      ) {
        initialCustomization = JSON.parse(
          JSON.stringify(editItem.customizationData)
        ) as Record<string, unknown>;
      }
    }
  }

  const categoryDoc = await resolveCategoryForProduct(db, {
    categoryId: product.categoryId,
    category: product.category,
  });
  const resolvedMode = resolveCustomizationMode(product, categoryDoc);
  const summary = categoryDoc ? buildCategorySummary(categoryDoc) : null;

  const serializedProduct: StorefrontProduct = {
    _id: product._id?.toString(),
    name: product.name,
    slug: product.slug,
    description: product.description || "",
    category: product.category,
    categoryId: product.categoryId?.toString(),
    basePrice: product.basePrice,
    compareAtPrice: product.compareAtPrice,
    customizationPrice: product.customizationPrice ?? 0,
    customizationModeOverride: product.customizationModeOverride ?? null,
    resolvedCustomizationMode: resolvedMode,
    attributes: product.attributes ?? {},
    customFields: product.customFields ?? [],
    images: product.images ?? [],
    variants: (product.variants ?? []).map((v) => ({
      attributes: v.attributes ?? {},
      size: v.size ?? "",
      color: v.color ?? "",
      priceOverride: v.priceOverride,
      stock: v.stock ?? 0,
      sku: v.sku ?? "",
    })),
    allowCustomization: resolvedMode !== "none",
    isFeatured: product.isFeatured,
    isActive: product.isActive,
    categorySummary: summary
      ? {
          _id: summary._id?.toString(),
          name: summary.name,
          slug: summary.slug,
          customizationMode: summary.customizationMode,
          customizationOptional: summary.customizationOptional,
          defaultCustomizationPrice: summary.defaultCustomizationPrice,
          previewTemplates: summary.previewTemplates ?? [],
          attributes: summary.attributes ?? [],
        }
      : null,
  };

  const categories: StorefrontCategory[] = rawCategories.map((c) => ({
    _id: c._id?.toHexString(),
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl,
    customizationMode: c.customizationMode,
    customizationOptional: c.customizationOptional,
    defaultCustomizationPrice: c.defaultCustomizationPrice,
    previewTemplates: c.previewTemplates ?? [],
    attributes: c.attributes ?? [],
    sortOrder: c.sortOrder,
    isFeatured: c.isFeatured,
    isActive: c.isActive,
  }));

  return (
    <StorefrontShell settings={mergePublicSettings(settingsDoc)} categories={categories}>
      <CustomizerClient
        product={serializedProduct}
        initialSku={initialSku}
        editItemIndex={parsedEditIndex}
        initialCustomization={initialCustomization}
      />
    </StorefrontShell>
  );
}

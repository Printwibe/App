import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getDatabase } from "@/lib/mongodb";
import {
  buildCategorySummary,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import { mergePublicSettings } from "@/lib/storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";
import type { Category, Product } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

async function loadProductPageData(slug: string) {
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

  if (!product) return null;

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

  return {
    settings: mergePublicSettings(settingsDoc),
    categories,
    product: serializedProduct,
  };
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const db = await getDatabase();
  const product = await db.collection<Product>("products").findOne({ slug, isActive: true });

  if (!product) {
    return { title: "Product Not Found | PrintWibe" };
  }

  const image = product.images?.[0] || "/placeholder.png";
  return {
    title: `${product.name} | PrintWibe`,
    description:
      product.description ||
      `Customize and order ${product.name} online with GST-inclusive INR pricing and all-India shipping.`,
    openGraph: {
      title: product.name,
      description: product.description,
      images: [image],
      url: `/products/${slug}`,
      type: "website",
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const data = await loadProductPageData(slug);

  if (!data) {
    notFound();
  }

  return (
    <StorefrontShell settings={data.settings} categories={data.categories}>
      <ProductDetailClient product={data.product} />
    </StorefrontShell>
  );
}

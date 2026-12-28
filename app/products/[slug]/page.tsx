import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getDatabase } from "@/lib/mongodb";
import {
  buildCategorySummary,
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import { mergePublicSettings } from "@/lib/storefront";
import { pageMetadata, productPath, toMetaDescription } from "@/lib/seo";
import { productBreadcrumbJsonLd, productJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/storefront/json-ld";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";
import type { Category, Product } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/** Cached per request: the metadata and the page share one load. */
const loadProductPageData = cache(async (slug: string) => {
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
});

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProductPageData(slug);
  if (!data) return { title: "Product Not Found" };

  const { product } = data;
  return pageMetadata({
    title: product.name,
    description: toMetaDescription(
      product.description,
      `Customize and order ${product.name} online with GST-inclusive INR pricing and all-India shipping.`
    ),
    path: productPath(product.slug),
    image: product.images[0] ? { url: product.images[0], alt: product.name } : undefined,
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const data = await loadProductPageData(slug);

  if (!data) {
    notFound();
  }

  return (
    <StorefrontShell settings={data.settings} categories={data.categories}>
      <JsonLd data={productJsonLd(data.product)} />
      <JsonLd data={productBreadcrumbJsonLd(data.product)} />
      <ProductDetailClient product={data.product} />
    </StorefrontShell>
  );
}

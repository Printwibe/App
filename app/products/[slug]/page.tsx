import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { resolveCategoryForProduct } from "@/lib/products";
import { pageMetadata, productPath, toMetaDescription } from "@/lib/seo";
import { loadStorefront, toStorefrontProduct } from "@/lib/storefront-data";
import { productBreadcrumbJsonLd, productJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/storefront/json-ld";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/** Cached per request: the metadata and the page share one load. */
const loadProductPageData = cache(async (slug: string) => {
  const { db, settings, categories } = await loadStorefront();
  const product = await db.collection<Product>("products").findOne({ slug, isActive: true });
  if (!product) return null;
  const category = await resolveCategoryForProduct(db, product);
  return { settings, categories, product: toStorefrontProduct(product, category) };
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

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { resolveCategoryForProduct } from "@/lib/products";
import { loadStorefront, toStorefrontProduct } from "@/lib/storefront-data";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CustomizerClient } from "@/components/storefront/customizer-client";
import type { Cart, Product } from "@/lib/types";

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
    title: product ? `Customize ${product.name}` : "Customize Product",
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

  const { db, settings, categories } = await loadStorefront();
  const product = await db.collection<Product>("products").findOne({ slug, isActive: true });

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

  const category = await resolveCategoryForProduct(db, product);

  return (
    <StorefrontShell settings={settings} categories={categories}>
      <CustomizerClient
        product={toStorefrontProduct(product, category)}
        initialSku={initialSku}
        editItemIndex={parsedEditIndex}
        initialCustomization={initialCustomization}
      />
    </StorefrontShell>
  );
}

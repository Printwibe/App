import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Grid3X3,
  MessageCircle,
  Palette,
  Truck,
  Upload,
} from "lucide-react";
import { getDatabase } from "@/lib/mongodb";
import { buildWhatsAppHref, mergePublicSettings } from "@/lib/storefront";
import { buildCategorySummary, resolveCustomizationMode } from "@/lib/products";
import { pageMetadata } from "@/lib/seo";
import { siteJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/storefront/json-ld";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ProductCard } from "@/components/storefront/product-card";
import { FaqAccordion } from "@/components/storefront/faq-accordion";
import type { StorefrontCategory, StorefrontProduct } from "@/components/storefront/types";
import type { Category, Product } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "PrintWibe - Custom Printed T-Shirts, Mugs & Gifts Online in India",
  absoluteTitle: true,
  description:
    "Design and order custom printed T-shirts, mugs, bottles, photo frames and gifts online. Single and bulk orders, GST-inclusive prices, all-India shipping.",
  path: "/",
});

async function loadHomepageData() {
  const db = await getDatabase();
  const [settingsDoc, rawCategories, featuredDocs] = await Promise.all([
    db.collection<StoreSettings>("settings").findOne({}),
    db
      .collection<Category>("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
    db
      .collection<Product>("products")
      .find({ isActive: true, isFeatured: true })
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray(),
  ]);

  let productDocs = featuredDocs;
  if (productDocs.length === 0) {
    productDocs = await db
      .collection<Product>("products")
      .find({ isActive: true })
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray();
  }

  const catById = new Map<string, Category>();
  const catBySlug = new Map<string, Category>();
  for (const cat of rawCategories) {
    if (cat._id) catById.set(cat._id.toHexString(), cat);
    catBySlug.set(cat.slug, cat);
  }

  const categories: StorefrontCategory[] = rawCategories.map((c) => ({
    _id: c._id?.toHexString(),
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl,
    customizationMode: c.customizationMode,
    customizationOptional: c.customizationOptional,
    defaultCustomizationPrice: c.defaultCustomizationPrice,
    attributes: c.attributes ?? [],
    sortOrder: c.sortOrder,
    isFeatured: c.isFeatured,
    isActive: c.isActive,
  }));

  const products: StorefrontProduct[] = productDocs.map((p) => {
    const matchedCat =
      (p.categoryId ? catById.get(p.categoryId.toHexString()) : undefined) ??
      catBySlug.get(p.category);
    const resolvedCustomizationMode = resolveCustomizationMode(p, matchedCat);
    const summary = matchedCat ? buildCategorySummary(matchedCat) : null;

    return {
      _id: p._id?.toHexString(),
      name: p.name,
      slug: p.slug,
      description: p.description,
      category: p.category,
      categoryId: p.categoryId?.toHexString(),
      basePrice: p.basePrice,
      compareAtPrice: p.compareAtPrice,
      customizationPrice: p.customizationPrice,
      customizationModeOverride: p.customizationModeOverride ?? null,
      resolvedCustomizationMode,
      attributes: p.attributes ?? {},
      customFields: p.customFields ?? [],
      images: p.images ?? [],
      variants: (p.variants ?? []).map((v) => ({
        attributes: v.attributes ?? {},
        size: v.size,
        color: v.color,
        priceOverride: v.priceOverride,
        stock: v.stock,
        sku: v.sku,
      })),
      allowCustomization: p.allowCustomization,
      isFeatured: p.isFeatured,
      isActive: p.isActive,
      categorySummary: summary
        ? {
            _id: summary._id?.toHexString(),
            name: summary.name,
            slug: summary.slug,
            customizationMode: summary.customizationMode,
            attributes: summary.attributes,
          }
        : null,
    };
  });

  return {
    settings: mergePublicSettings(settingsDoc),
    categories,
    products,
  };
}

export default async function HomePage() {
  const { settings, categories, products } = await loadHomepageData();
  const waHref = buildWhatsAppHref(
    settings.whatsappNumber,
    "Hi PrintWibe, I'd like to discuss a bulk custom printing order."
  );

  return (
    <StorefrontShell settings={settings} categories={categories}>
      <JsonLd data={siteJsonLd(settings)} />
      {/* 1. Split Hero Banner */}
      <section className="border-b border-[#e2e8f0] bg-[#f8fafc]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
          <div className="space-y-6">
            <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-[#0f2744] sm:text-4xl lg:text-[46px]">
              {settings.hero.headline}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
              {settings.hero.subcopy}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/products"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2"
              >
                <span>{settings.hero.primaryCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/bulk-quote"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-[#0f2744] bg-white px-6 text-sm font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2"
              >
                {settings.hero.secondaryCta}
              </Link>
            </div>
          </div>

          <div className="relative">
            {settings.hero.imageUrl ? (
              <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm">
                <img
                  src={settings.hero.imageUrl}
                  alt="PrintWibe custom printed products showcase"
                  fetchPriority="high"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white p-3 shadow-xs">
                  <img
                    src="/blank-white-t-shirt-product-mockup.jpg"
                    alt="Custom printed T-shirt blank"
                    fetchPriority="high"
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                </div>
                <div className="grid grid-rows-2 gap-3 sm:gap-4">
                  <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white p-2.5 shadow-xs">
                    <img
                      src="/white-ceramic-coffee-mug-product-mockup.jpg"
                      alt="Personalized ceramic coffee mug blank"
                      className="h-full max-h-[156px] w-full rounded-xl object-cover"
                    />
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white p-2.5 shadow-xs">
                    <img
                      src="/white-water-bottle-product-mockup.jpg"
                      alt="Custom printed sipper bottle blank"
                      className="h-full max-h-[156px] w-full rounded-xl object-cover"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Dynamic Active Categories Strip */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="text-xl font-extrabold tracking-tight text-[#0f2744] sm:text-2xl">
            Popular Categories to Customize
          </h2>
          <Link
            href="/products"
            className="shrink-0 text-sm font-semibold text-[#0369a1] hover:underline"
          >
            View All
          </Link>
        </div>

        {categories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-10 text-center">
            <p className="text-sm font-medium text-[#475569]">
              Categories will appear here once added from the admin panel.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={`/products?category=${encodeURIComponent(cat.slug)}`}
                className="group flex flex-col items-center gap-2.5 text-center"
              >
                <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f1f5f9] transition-all group-hover:border-[#009fe3] group-hover:shadow-sm">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <Grid3X3 className="h-7 w-7 text-[#64748b]" aria-hidden="true" />
                  )}
                </div>
                <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#0f2744] transition-colors group-hover:text-[#0369a1]">
                  {cat.name}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 3. Featured Products 4-Column Grid */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#0f2744] sm:text-2xl">
              Featured Custom Products
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              All listed INR prices are GST-inclusive.
            </p>
          </div>
          <Link
            href="/products"
            className="shrink-0 text-sm font-semibold text-[#0369a1] hover:underline"
          >
            Shop All
          </Link>
        </div>

        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#475569]">
              No products published yet. Check back soon or request a custom bulk quote.
            </p>
            <Link
              href="/bulk-quote"
              className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-[#0369a1] px-5 text-sm font-semibold text-white hover:bg-[#075985]"
            >
              Request Bulk Quote
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product._id || product.slug} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 4. 3-Step How It Works */}
      <section className="border-y border-[#e2e8f0] bg-[#f1f5f9]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 text-center">
            <h2 className="text-xl font-extrabold tracking-tight text-[#0f2744] sm:text-2xl">
              How It Works
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              From idea to doorstep in three simple steps.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                step: "1",
                title: "Pick Your Product",
                description:
                  "Choose from apparel, mugs, bottles, frames, bags, and corporate gifts with clear INR pricing.",
                icon: Palette,
              },
              {
                step: "2",
                title: "Customize or Upload",
                description:
                  "Preview your artwork live on supported templates, or upload print files with placement notes.",
                icon: Upload,
              },
              {
                step: "3",
                title: "Printed & Shipped Across India",
                description:
                  "Pay securely with Razorpay or Cash on Delivery. We print your order and ship across India.",
                icon: Truck,
              },
            ].map(({ step, title, description, icon: Icon }) => (
              <div
                key={step}
                className="flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-white p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="tabular-nums inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0f2744] text-sm font-bold text-white">
                    {step}
                  </span>
                  <Icon className="h-5 w-5 text-[#009fe3]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-[#0f2744]">{title}</h3>
                <p className="text-sm leading-relaxed text-[#475569]">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Small Business & Bulk Orders Band */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#0f2744] bg-[#0f2744] px-6 py-10 text-white sm:px-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7dd3fc]">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Small Business & Corporate Printing</span>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Ordering for a Team, Event, or Brand?
            </h2>
            <p className="text-sm leading-relaxed text-[#cbd5e1] sm:text-base">
              Share your quantity, preferred deadline, and logo or artwork. We will respond with custom bulk pricing tailored to your run.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/bulk-quote"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985]"
            >
              <span>Request Bulk Quote</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chat on WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* 6. Print Guidelines & FAQ Accordion */}
      <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-6 text-center">
          <h2 className="text-xl font-extrabold tracking-tight text-[#0f2744] sm:text-2xl">
            Print Guidelines & FAQ
          </h2>
          <p className="mt-1.5 text-sm text-[#475569]">
            Everything you need to know about artwork files, dispatch, and orders.
          </p>
        </div>
        <FaqAccordion items={settings.faqs} />
      </section>
    </StorefrontShell>
  );
}

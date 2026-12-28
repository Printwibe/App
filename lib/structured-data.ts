import { getEffectiveCustomizationFee, getEffectiveUnitPrice } from "@/lib/customization";
import { absoluteUrl, categoryPath, getSiteUrl, productPath, SITE_NAME } from "@/lib/seo";
import type { PublicStoreSettings } from "@/lib/storefront";
import type { StorefrontProduct } from "@/components/storefront/types";

/**
 * schema.org data for search engines. Only state what the shop really has:
 * search engines penalise ratings, prices or stock that the page does not show.
 */
type JsonLdObject = Record<string, unknown>;

const organizationId = () => `${getSiteUrl()}/#organization`;

export function siteJsonLd(settings: PublicStoreSettings): JsonLdObject {
  const { address, city, state, postalCode, country } = settings;
  const profiles = Object.values(settings.socialMedia).filter(
    (url) => typeof url === "string" && /^https?:\/\//i.test(url)
  );

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${getSiteUrl()}/#website`,
        url: getSiteUrl(),
        name: SITE_NAME,
        alternateName: ["Print Wibe", "print-wibe"],
        publisher: { "@id": organizationId() },
      },
      {
        "@type": "OnlineStore",
        "@id": organizationId(),
        name: settings.storeName,
        url: getSiteUrl(),
        logo: absoluteUrl("/brand/logo-emblem.png"),
        description: settings.aboutUs.trim() || undefined,
        email: settings.supportEmail.trim() || undefined,
        telephone: settings.phone.trim() || undefined,
        address:
          address.trim() && city.trim()
            ? {
                "@type": "PostalAddress",
                streetAddress: address,
                addressLocality: city,
                addressRegion: state || undefined,
                postalCode: postalCode || undefined,
                addressCountry: country,
              }
            : undefined,
        sameAs: profiles.length > 0 ? profiles : undefined,
      },
    ],
  };
}

export function productJsonLd(product: StorefrontProduct): JsonLdObject {
  const url = absoluteUrl(productPath(product.slug));
  // The same price the product page shows, with the customization fee if it applies.
  const fee = getEffectiveCustomizationFee(
    product.resolvedCustomizationMode ?? "none",
    product.customizationPrice ?? 0,
    false
  );
  const variants = product.variants ?? [];
  const prices = (variants.length > 0 ? variants : [null]).map(
    (variant) => getEffectiveUnitPrice(product.basePrice, variant) + fee
  );
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const inStock = variants.length === 0 || variants.some((variant) => (variant.stock ?? 0) > 0);

  const offer = {
    url,
    priceCurrency: "INR",
    availability: `https://schema.org/${inStock ? "InStock" : "OutOfStock"}`,
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@id": organizationId(), "@type": "OnlineStore", name: SITE_NAME },
  };

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url,
    description: product.description?.trim() || undefined,
    image: product.images?.length ? product.images.map(absoluteUrl) : undefined,
    category: product.categorySummary?.name,
    sku: variants.length === 1 ? variants[0].sku || undefined : undefined,
    offers:
      low === high
        ? { "@type": "Offer", price: low, ...offer }
        : { "@type": "AggregateOffer", lowPrice: low, highPrice: high, offerCount: prices.length, ...offer },
  };
}

/** Matches the breadcrumb shown at the top of the product page. */
export function productBreadcrumbJsonLd(product: StorefrontProduct): JsonLdObject {
  const trail = [
    { name: "Home", path: "/" },
    {
      name: product.categorySummary?.name || product.category,
      path: categoryPath(product.categorySummary?.slug || product.category),
    },
    { name: product.name, path: productPath(product.slug) },
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: absoluteUrl(path),
    })),
  };
}

/** "<" is escaped so that text from the database cannot close the script tag. */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

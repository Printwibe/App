import type { Metadata } from "next";

export const SITE_NAME = "PrintWibe";

const SHARE_IMAGE = {
  url: "/brand/share.png",
  width: 1200,
  height: 630,
  alt: "PrintWibe - custom printed T-shirts, mugs, bottles and gifts",
};

/** The public address of the site, without a slash at the end. */
export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://www.printwibe.com").replace(/\/+$/, "");
}

/** Turns "/path" into a full address. Full addresses are returned as they are. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return pathOrUrl === "/" ? getSiteUrl() : new URL(pathOrUrl, `${getSiteUrl()}/`).toString();
}

export function productPath(slug: string): string {
  return `/products/${encodeURIComponent(slug)}`;
}

export function categoryPath(slug: string, page = 1): string {
  const params = new URLSearchParams();
  if (slug) params.set("category", slug);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/products?${query}` : "/products";
}

/** One line of text, cut at a word so that search results do not cut it for us. */
export function toMetaDescription(text: string | undefined, fallback: string, max = 160): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim() || fallback;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:-]+$/, "")}…`;
}

interface PageSeo {
  /** Without the site name: the root layout adds " | PrintWibe". */
  title: string;
  description: string;
  /** The one address search engines should use for this page. */
  path: string;
  image?: { url: string; alt: string };
  /** Set when the title already holds the site name. */
  absoluteTitle?: boolean;
}

/**
 * Metadata for a page that should appear in search results. Next.js replaces
 * `openGraph` and `twitter` as a whole, so each page needs the complete set.
 */
export function pageMetadata({ title, description, path, image, absoluteTitle }: PageSeo): Metadata {
  const shareImage = image ? { url: absoluteUrl(image.url), alt: image.alt } : SHARE_IMAGE;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      url: absoluteUrl(path),
      title,
      description,
      images: [shareImage],
    },
    twitter: { card: "summary_large_image", title, description, images: [shareImage] },
  };
}

const FILTER_PARAMS = ["search", "sort", "minPrice", "maxPrice", "customizationMode"];

/** Filtered lists repeat the same products, so only plain and category lists are indexed. */
export function hasCatalogFilters(params: URLSearchParams): boolean {
  return [...params].some(
    ([key, value]) => value.trim() !== "" && (FILTER_PARAMS.includes(key) || key.startsWith("attr."))
  );
}

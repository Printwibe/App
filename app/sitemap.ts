import type { MetadataRoute } from "next"
import { getDatabase } from "@/lib/mongodb"
import { absoluteUrl, categoryPath, productPath } from "@/lib/seo"
import type { Category, Product } from "@/lib/types"

/** Without this the list is fixed at build time and new products are missing. */
export const dynamic = "force-dynamic"

const STATIC_PATHS = [
  "/",
  "/products",
  "/bulk-quote",
  "/contact",
  "/shipping",
  "/returns",
  "/privacy",
  "/terms",
]

/** Next.js writes addresses into the XML as they are, so "&" must be escaped here. */
function xmlUrl(pathOrUrl: string): string {
  return absoluteUrl(pathOrUrl).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Dates are given only where we know the real one. Search engines stop
  // trusting them when every page claims to have changed today.
  const staticRoutes: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({ url: xmlUrl(path) }))

  try {
    const db = await getDatabase()
    const [products, categories] = await Promise.all([
      db
        .collection<Product>("products")
        .find({ isActive: true })
        .project<Pick<Product, "slug" | "images" | "updatedAt" | "category" | "categoryId">>({
          slug: 1,
          images: 1,
          updatedAt: 1,
          category: 1,
          categoryId: 1,
        })
        .toArray(),
      db.collection<Category>("categories").find({ isActive: true }).sort({ sortOrder: 1 }).toArray(),
    ])

    // An empty category page has nothing to offer in search results.
    const usedCategories = new Set(
      products.flatMap((product) => [product.category, product.categoryId?.toString()])
    )

    return [
      ...staticRoutes,
      ...categories
        .filter((c) => usedCategories.has(c.slug) || usedCategories.has(c._id?.toString()))
        .map((c) => ({ url: xmlUrl(categoryPath(c.slug)), lastModified: c.updatedAt })),
      ...products.map((product) => ({
        url: xmlUrl(productPath(product.slug)),
        lastModified: product.updatedAt,
        images: product.images?.length ? product.images.map(xmlUrl) : undefined,
      })),
    ]
  } catch (error) {
    console.error("Error generating sitemap:", error)
    return staticRoutes
  }
}

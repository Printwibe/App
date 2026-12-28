import type { MetadataRoute } from "next"
import { absoluteUrl } from "@/lib/seo"

/**
 * Private pages are not listed here on purpose. They carry a "noindex" header
 * (see next.config.mjs), and a crawler that is blocked never gets to see it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  }
}

import type { MetadataRoute } from "next"
import { SITE_NAME } from "@/lib/seo"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} - Custom Printing & Personalized Gifts`,
    short_name: SITE_NAME,
    description: "Custom printed T-shirts, mugs, bottles and gifts, delivered across India.",
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#0f2744",
    icons: [
      { src: "/brand/logo-emblem.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  }
}

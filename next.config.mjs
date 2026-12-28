/** Safe for every page: these do not limit which scripts or images can load. */
const enforcedCsp = [
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://*.razorpay.com",
].join("; ")

/**
 * Only reported in the browser console for now. Next.js, Razorpay and Google
 * Analytics add scripts of their own, so check a real test payment without
 * reports before moving this into the enforced policy above.
 */
const reportOnlyCsp =
  "script-src 'self' 'unsafe-inline' https://*.razorpay.com https://www.googletagmanager.com https://va.vercel-scripts.com"

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
]

/** Pages and data that must never appear in search results. */
const privatePaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/cart",
  "/checkout/:path*",
  "/order-success",
  "/profile/:path*",
  "/products/:slug/customize",
  "/v1/:path*",
  "/api/:path*",
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privatePaths.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
      {
        // API routes are left out because the invoice sends its own, stricter policy.
        source: "/((?!api/).*)",
        headers: [
          { key: "Content-Security-Policy", value: enforcedCsp },
          { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp },
        ],
      },
      {
        // Uploaded files must never run as a page of our site.
        source: "/uploads/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; style-src 'unsafe-inline'; sandbox" }],
      },
    ]
  },
}

export default nextConfig

import type React from "react";
import type { Metadata } from "next";
import Script from "next/script";
import {
  Plus_Jakarta_Sans,
  Noto_Sans_Devanagari,
  Geist_Mono,
} from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { ToastProvider } from "@/components/toast/toast-provider";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/components/auth/auth-provider";
import { isGoogleOAuthConfigured } from "@/lib/auth/next-auth";
import { getSiteUrl, SITE_NAME } from "@/lib/seo";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-devanagari",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const siteUrl = getSiteUrl();
const gaMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();

export const metadata: Metadata = {
  title: {
    default: "PrintWibe - Custom Printed T-Shirts, Mugs & Gifts Online in India",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Design and order custom printed products online. Upload your artwork on t-shirts, mugs, bottles, photoframes and more. All-India shipping with Razorpay and COD.",
  keywords: [
    "custom prints",
    "personalized products",
    "custom t-shirts",
    "custom mugs",
    "custom bottles",
    "custom design",
    "print on demand",
    "personalized gifts",
    "custom apparel",
    "photo mugs",
    "design your own",
    "bulk printing",
    "corporate gifts",
    "India",
  ],
  authors: [{ name: "PrintWibe", url: siteUrl }],
  creator: "PrintWibe",
  publisher: "PrintWibe",
  generator: "Next.js",
  metadataBase: new URL(siteUrl),
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/brand/logo-emblem.png", type: "image/png" },
    ],
    apple: "/apple-icon.png",
  },
  // Pages set their own address with pageMetadata(). A canonical here would be
  // inherited by every page and tell search engines they are all the home page.
  robots: {
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
  category: "e-commerce",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${notoSansDevanagari.variable} ${geistMono.variable}`}
    >
      <head>
        {/* Google Analytics (enabled only when NEXT_PUBLIC_GA_MEASUREMENT_ID is configured) */}
        {gaMeasurementId && (
          <>
            <Script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`}
              strategy="afterInteractive"
            />
            <Script
              id="google-analytics"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());
                  gtag('config', ${JSON.stringify(gaMeasurementId)});
                `,
              }}
            />
          </>
        )}
      </head>
      <body className="font-sans antialiased bg-background text-foreground" suppressHydrationWarning>
        <AuthProvider enabled={isGoogleOAuthConfigured()}>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
        <Toaster />
        <SonnerToaster theme="light" richColors />
        <Analytics />
      </body>
    </html>
  );
}

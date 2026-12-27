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

const siteUrl = (
  process.env.NEXT_PUBLIC_APP_URL || "https://printwibe.in"
).replace(/\/$/, "");
const gaMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();

export const metadata: Metadata = {
  title: "PrintWibe - Wear Ideas | Built Excellence",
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
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: "PrintWibe",
    title: "PrintWibe - Custom Printed Products | Design Your Own Merch",
    description:
      "Upload your designs and create custom printed t-shirts, mugs, bottles & more. High-quality printing and all-India delivery.",
    images: [
      {
        url: "/brand/logo-lockup.png",
        width: 800,
        height: 800,
        alt: "PrintWibe - Wear Ideas | Built Excellence",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PrintWibe - Custom Printed Products",
    description:
      "Design custom t-shirts, mugs, bottles & more. Upload your artwork and get premium quality prints delivered across India.",
    images: ["/brand/logo-lockup.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
  category: "e-commerce",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "PrintWibe",
    url: siteUrl,
    logo: `${siteUrl}/brand/logo-emblem.png`,
    description:
      "Design and order custom printed products online across India. T-shirts, mugs, bottles, photoframes and more.",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "Customer Service",
      areaServed: "IN",
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteUrl}/products?search={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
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

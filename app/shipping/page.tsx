import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Shipping Policy",
  description: "All-India shipping timelines, rates, and dispatch details for PrintWibe orders.",
  path: "/shipping",
});

export default function ShippingPage() {
  return <LegalPageView type="shipping" />;
}

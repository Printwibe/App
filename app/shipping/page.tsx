import type { Metadata } from "next";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shipping Policy | PrintWibe",
  description: "All-India shipping timelines, rates, and dispatch details for PrintWibe orders.",
};

export default function ShippingPage() {
  return <LegalPageView type="shipping" />;
}

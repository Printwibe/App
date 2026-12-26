import type { Metadata } from "next";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Returns & Refunds Policy | PrintWibe",
  description: "PrintWibe returns, replacements, and refund policy for custom-printed products.",
};

export default function ReturnsPage() {
  return <LegalPageView type="returns" />;
}

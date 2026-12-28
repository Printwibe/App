import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Returns & Refunds Policy",
  description: "PrintWibe returns, replacements, and refund policy for custom-printed products.",
  path: "/returns",
});

export default function ReturnsPage() {
  return <LegalPageView type="returns" />;
}

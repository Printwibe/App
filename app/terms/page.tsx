import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Terms & Conditions",
  description: "Terms and conditions for ordering custom-printed products from PrintWibe.",
  path: "/terms",
});

export default function TermsPage() {
  return <LegalPageView type="terms" />;
}

import type { Metadata } from "next";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & Conditions | PrintWibe",
  description: "Terms and conditions for ordering custom-printed products from PrintWibe.",
};

export default function TermsPage() {
  return <LegalPageView type="terms" />;
}

import type { Metadata } from "next";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Policy | PrintWibe",
  description: "Read how PrintWibe collects, uses, and protects your personal information.",
};

export default function PrivacyPage() {
  return <LegalPageView type="privacy" />;
}

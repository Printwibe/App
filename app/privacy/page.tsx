import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPageView } from "@/components/storefront/legal-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description: "Read how PrintWibe collects, uses, and protects your personal information.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return <LegalPageView type="privacy" />;
}

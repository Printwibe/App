import type { ReactNode } from "react";
import type { PublicStoreSettings } from "@/lib/storefront";
import type { StorefrontCategory } from "./types";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { WhatsAppFloat } from "./whatsapp-float";

interface StorefrontShellProps {
  children: ReactNode;
  settings?: PublicStoreSettings;
  categories?: StorefrontCategory[];
}

export function StorefrontShell({ children, settings, categories }: StorefrontShellProps) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white text-[#0f172a]">
      <SiteHeader initialSettings={settings} initialCategories={categories} />
      <main className="flex-1">{children}</main>
      <SiteFooter initialSettings={settings} initialCategories={categories} />
      <WhatsAppFloat whatsappNumber={settings?.whatsappNumber} />
    </div>
  );
}

import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Truck, RotateCcw } from "lucide-react";
import { getDatabase } from "@/lib/mongodb";
import { sanitizePageHtml } from "@/lib/sanitize-page";
import { mergePublicSettings } from "@/lib/storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import type { StorefrontCategory } from "@/components/storefront/types";
import type { Category, LegalPage, LegalPageType } from "@/lib/types";
import type { StoreSettings } from "@/app/api/v1/admin/settings/route";

const LEGAL_META: Record<
  LegalPageType,
  { label: string; href: string; fallbackTitle: string; fallbackIntro: string }
> = {
  privacy: {
    label: "Privacy Policy",
    href: "/privacy",
    fallbackTitle: "Privacy Policy",
    fallbackIntro:
      "We respect your privacy and only use your order and contact details to fulfill purchases, share delivery updates, and support your requests.",
  },
  terms: {
    label: "Terms & Conditions",
    href: "/terms",
    fallbackTitle: "Terms & Conditions",
    fallbackIntro:
      "These terms govern orders, custom artwork submissions, payments, and deliveries placed through PrintWibe.",
  },
  shipping: {
    label: "Shipping Policy",
    href: "/shipping",
    fallbackTitle: "Shipping Policy",
    fallbackIntro:
      "PrintWibe ships custom-printed single and bulk orders across India. Production timelines and courier delivery estimates vary by product and PIN code.",
  },
  returns: {
    label: "Returns & Refunds",
    href: "/returns",
    fallbackTitle: "Returns & Refunds Policy",
    fallbackIntro:
      "Because personalized products are made to order with your artwork, returns and replacements are accepted for damaged, defective, or incorrectly printed items.",
  },
};

function renderIcon(type: LegalPageType) {
  if (type === "privacy") return <ShieldCheck className="h-4 w-4" />;
  if (type === "shipping") return <Truck className="h-4 w-4" />;
  if (type === "returns") return <RotateCcw className="h-4 w-4" />;
  return <FileText className="h-4 w-4" />;
}

export async function LegalPageView({ type }: { type: LegalPageType }) {
  const db = await getDatabase();
  const [settingsDoc, rawCategories, legalPage] = await Promise.all([
    db.collection<StoreSettings>("settings").findOne({}),
    db
      .collection<Category>("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
    db.collection<LegalPage>("legalPages").findOne({ type, isActive: true }),
  ]);

  const settings = mergePublicSettings(settingsDoc);
  const categories: StorefrontCategory[] = rawCategories.map((c) => ({
    _id: c._id?.toHexString(),
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl,
    customizationMode: c.customizationMode,
    customizationOptional: c.customizationOptional,
    defaultCustomizationPrice: c.defaultCustomizationPrice,
    attributes: c.attributes ?? [],
    sortOrder: c.sortOrder,
    isFeatured: c.isFeatured,
    isActive: c.isActive,
  }));

  const meta = LEGAL_META[type];
  const allLinks = (["terms", "privacy", "shipping", "returns"] as LegalPageType[]).map(
    (key) => ({ key, ...LEGAL_META[key] })
  );

  return (
    <StorefrontShell settings={settings} categories={categories}>
      <section className="border-b border-[#e2e8f0] bg-[#f8fafc] py-8 md:py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0369a1] hover:text-[#0f2744] transition-colors mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f2744]">
            {legalPage?.title || meta.fallbackTitle}
          </h1>
          {legalPage && (
            <p className="mt-2 text-xs sm:text-sm text-[#475569] tabular-nums">
              Last updated:{" "}
              {new Date(legalPage.updatedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}{" "}
              · Version {legalPage.version}
            </p>
          )}
        </div>
      </section>

      <section className="py-8 md:py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <aside className="md:col-span-1">
              <nav
                aria-label="Legal policies"
                className="flex md:flex-col gap-1.5 overflow-x-auto pb-2 md:pb-0"
              >
                {allLinks.map((item) => {
                  const active = item.key === type;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors border ${
                        active
                          ? "bg-[#0f2744] text-white border-[#0f2744]"
                          : "bg-white text-[#475569] border-[#e2e8f0] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                      }`}
                    >
                      {renderIcon(item.key)}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </aside>

            <article className="md:col-span-3 rounded-xl border border-[#e2e8f0] bg-white p-6 sm:p-8">
              {legalPage ? (
                <div
                  className="prose prose-sm sm:prose-base max-w-none prose-headings:text-[#0f2744] prose-p:text-[#334155] prose-a:text-[#0369a1] prose-li:text-[#334155]"
                  dangerouslySetInnerHTML={{ __html: sanitizePageHtml(legalPage.content) }}
                />
              ) : (
                <div className="space-y-4">
                  <p className="text-sm sm:text-base leading-relaxed text-[#334155]">
                    {meta.fallbackIntro}
                  </p>
                  <p className="text-sm text-[#475569]">
                    Our full {meta.label.toLowerCase()} text is being updated. If
                    you have any questions, please{" "}
                    <Link
                      href="/contact"
                      className="font-medium text-[#0369a1] underline hover:text-[#0f2744]"
                    >
                      contact our support team
                    </Link>
                    .
                  </p>
                </div>
              )}
            </article>
          </div>
        </div>
      </section>
    </StorefrontShell>
  );
}

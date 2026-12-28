import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { MapPin, Phone, Mail, Clock, MessageCircle, ArrowRight } from "lucide-react";
import { getDatabase } from "@/lib/mongodb";
import { buildWhatsAppHref, mergePublicSettings } from "@/lib/storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ContactForm } from "@/components/contact/contact-form";
import type { StorefrontCategory } from "@/components/storefront/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Contact Us",
  description:
    "Reach out to PrintWibe for order help, custom printing questions, or bulk order inquiries across India.",
  path: "/contact",
});

export default async function ContactPage() {
  const db = await getDatabase();
  const [rawSettings, rawCategories] = await Promise.all([
    db.collection("settings").findOne({}),
    db
      .collection("categories")
      .find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .toArray(),
  ]);

  const settings = mergePublicSettings(rawSettings);
  const categories: StorefrontCategory[] = rawCategories.map((c) => ({
    _id: c._id?.toString(),
    name: String(c.name || ""),
    slug: String(c.slug || ""),
    description: typeof c.description === "string" ? c.description : "",
    imageUrl: typeof c.imageUrl === "string" ? c.imageUrl : "",
    customizationMode: c.customizationMode || "upload_notes",
    attributes: Array.isArray(c.attributes) ? c.attributes : [],
    sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : 0,
    isFeatured: Boolean(c.isFeatured),
    isActive: Boolean(c.isActive),
  }));

  const addressParts = [
    settings.address,
    [settings.city, settings.state, settings.postalCode]
      .filter(Boolean)
      .join(", "),
    settings.address || settings.city || settings.state ? settings.country : "",
  ].filter(Boolean);

  const hasAddress = addressParts.length > 0;
  const hasPhone = Boolean(settings.phone?.trim());
  const hasEmail = Boolean(settings.supportEmail?.trim());
  const hasHours = Boolean(settings.businessHours?.trim());
  const whatsappHref = buildWhatsAppHref(
    settings.whatsappNumber,
    "Hi PrintWibe! I have a question."
  );
  const hasAnyContactInfo =
    hasAddress || hasPhone || hasEmail || hasHours || Boolean(whatsappHref);

  return (
    <StorefrontShell settings={settings} categories={categories}>
      {/* Hero */}
      <section className="border-b border-[#e2e8f0] bg-[#f1f5f9]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0369a1]">
            Support
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0f2744] sm:text-4xl">
            Get in Touch
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#475569] sm:text-base">
            Have a question about custom printing, artwork requirements, or an existing order? Send us a message and we&apos;ll help you out.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="mb-4 text-xl font-bold text-[#0f2744]">
              Send Us a Message
            </h2>
            <ContactForm />
          </div>

          <div className="space-y-6 lg:col-span-5">
            {hasAnyContactInfo && (
              <div className="rounded-xl border border-[#e2e8f0] bg-white p-6 shadow-sm space-y-5">
                <h2 className="text-lg font-bold text-[#0f2744]">
                  Contact Information
                </h2>

                {hasAddress && (
                  <div className="flex gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0f2744]">Address</h3>
                      <p className="mt-0.5 text-sm text-[#475569] leading-relaxed">
                        {addressParts.map((line, idx) => (
                          <span key={idx}>
                            {line}
                            {idx < addressParts.length - 1 && <br />}
                          </span>
                        ))}
                      </p>
                    </div>
                  </div>
                )}

                {hasPhone && (
                  <div className="flex gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0f2744]">Phone</h3>
                      <a
                        href={`tel:${settings.phone.replace(/\s+/g, "")}`}
                        className="mt-0.5 block text-sm text-[#475569] hover:text-[#0369a1] tabular-nums"
                      >
                        {settings.phone}
                      </a>
                    </div>
                  </div>
                )}

                {hasEmail && (
                  <div className="flex gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0f2744]">Email</h3>
                      <a
                        href={`mailto:${settings.supportEmail}`}
                        className="mt-0.5 block text-sm text-[#475569] hover:text-[#0369a1]"
                      >
                        {settings.supportEmail}
                      </a>
                    </div>
                  </div>
                )}

                {hasHours && (
                  <div className="flex gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0f2744]">
                        Business Hours
                      </h3>
                      <p className="mt-0.5 text-sm text-[#475569]">
                        {settings.businessHours}
                      </p>
                    </div>
                  </div>
                )}

                {whatsappHref && (
                  <div className="pt-2">
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#16a34a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803d]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Message on WhatsApp
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Bulk Quote callout */}
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-6">
              <h3 className="text-base font-bold text-[#0f2744]">
                Need pricing for a bulk order?
              </h3>
              <p className="mt-1.5 text-sm text-[#475569]">
                Upload your logo or artwork and share approximate quantities on our dedicated Bulk Quote form for faster turnaround.
              </p>
              <Link
                href="/bulk-quote"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:text-[#0f2744]"
              >
                Request Bulk Quote
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </StorefrontShell>
  );
}

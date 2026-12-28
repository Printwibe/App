"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, MapPin, Phone, Clock, MessageCircle } from "lucide-react";
import { buildWhatsAppHref, type PublicStoreSettings } from "@/lib/storefront";
import { CookieSettingsButton } from "./cookie-settings-button";
import type { StorefrontCategory } from "./types";

interface SiteFooterProps {
  initialSettings?: PublicStoreSettings;
  initialCategories?: StorefrontCategory[];
}

export function SiteFooter({ initialSettings, initialCategories }: SiteFooterProps) {
  const [settings, setSettings] = useState<PublicStoreSettings | undefined>(initialSettings);
  const [categories, setCategories] = useState<StorefrontCategory[]>(initialCategories ?? []);

  useEffect(() => {
    if (!initialSettings) {
      fetch("/api/settings")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.settings) setSettings(data.settings);
        })
        .catch(() => {});
    }
    if (!initialCategories) {
      fetch("/api/categories")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.categories)) setCategories(data.categories);
        })
        .catch(() => {});
    }
  }, [initialSettings, initialCategories]);

  const hasStreetAddress = Boolean(
    settings?.address?.trim() ||
      settings?.city?.trim() ||
      settings?.state?.trim() ||
      settings?.postalCode?.trim()
  );

  const addressParts = hasStreetAddress
    ? [
        settings?.address,
        settings?.city,
        settings?.state,
        settings?.postalCode,
        settings?.country,
      ].filter((part): part is string => Boolean(part && part.trim().length > 0))
    : [];

  const socialLinks = [
    { label: "Instagram", href: settings?.socialMedia?.instagram?.trim() },
    { label: "Facebook", href: settings?.socialMedia?.facebook?.trim() },
    { label: "Twitter", href: settings?.socialMedia?.twitter?.trim() },
    { label: "LinkedIn", href: settings?.socialMedia?.linkedin?.trim() },
  ].filter((item): item is { label: string; href: string } =>
    Boolean(item.href && /^https?:\/\//i.test(item.href))
  );

  const hasContactDetails = Boolean(
    settings?.supportEmail?.trim() ||
      settings?.phone?.trim() ||
      settings?.whatsappNumber?.trim() ||
      addressParts.length > 0 ||
      settings?.businessHours?.trim()
  );

  const waHref = buildWhatsAppHref(settings?.whatsappNumber);

  return (
    <footer className="bg-[#0f2744] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand column */}
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <img
                src={settings?.logoUrl?.trim() || "/brand/logo-emblem.png"}
                alt={settings?.storeName || "PrintWibe"}
                className="h-9 w-9 rounded-md bg-white p-0.5 object-contain"
              />
              <div className="flex flex-col leading-none">
                <span className="text-lg font-extrabold tracking-tight text-white">
                  print-wibe
                </span>
                <span className="mt-0.5 font-devanagari text-[11px] font-medium text-[#cbd5e1]">
                  प्रिंट-वाईब
                </span>
              </div>
            </Link>
            <p className="text-xs font-semibold tracking-wide text-[#7dd3fc]">
              Wear Ideas | Built Excellence
            </p>
            <p className="text-sm leading-relaxed text-[#cbd5e1]">
              {settings?.aboutUs?.trim() ||
                "Custom printing and personalized gifts delivered across India. Single orders and bulk corporate runs."}
            </p>
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-3 pt-1">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-[#cbd5e1] underline-offset-4 transition-colors hover:text-white hover:underline"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
                Razorpay
              </span>
              <span className="inline-flex items-center rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
                UPI
              </span>
              <span className="inline-flex items-center rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
                COD
              </span>
            </div>
          </div>

          {/* Active Categories */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Categories</h3>
            <ul className="space-y-2 text-sm text-[#cbd5e1]">
              <li>
                <Link href="/products" className="transition-colors hover:text-white">
                  All Products
                </Link>
              </li>
              {categories.slice(0, 7).map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/products?category=${encodeURIComponent(cat.slug)}`}
                    className="transition-colors hover:text-white"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Quick Links</h3>
            <ul className="space-y-2 text-sm text-[#cbd5e1]">
              <li>
                <Link href="/products" className="transition-colors hover:text-white">
                  Shop All
                </Link>
              </li>
              <li>
                <Link href="/bulk-quote" className="transition-colors hover:text-white">
                  Bulk Quote
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-white">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/profile/orders" className="transition-colors hover:text-white">
                  Track Orders
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact details — hidden cleanly when owner hasn't configured them */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Support</h3>
            {hasContactDetails ? (
              <ul className="space-y-2.5 text-sm text-[#cbd5e1]">
                {settings?.supportEmail?.trim() && (
                  <li className="flex items-start gap-2">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#009fe3]" aria-hidden="true" />
                    <a
                      href={`mailto:${settings.supportEmail}`}
                      className="break-all transition-colors hover:text-white"
                    >
                      {settings.supportEmail}
                    </a>
                  </li>
                )}
                {settings?.phone?.trim() && (
                  <li className="flex items-start gap-2">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#009fe3]" aria-hidden="true" />
                    <a href={`tel:${settings.phone}`} className="transition-colors hover:text-white">
                      {settings.phone}
                    </a>
                  </li>
                )}
                {waHref && (
                  <li className="flex items-start gap-2">
                    <MessageCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#009fe3]"
                      aria-hidden="true"
                    />
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="transition-colors hover:text-white"
                    >
                      WhatsApp Support
                    </a>
                  </li>
                )}
                {addressParts.length > 0 && (
                  <li className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#009fe3]" aria-hidden="true" />
                    <span>{addressParts.join(", ")}</span>
                  </li>
                )}
                {settings?.businessHours?.trim() && (
                  <li className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#009fe3]" aria-hidden="true" />
                    <span>{settings.businessHours}</span>
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-sm text-[#cbd5e1]">
                Have a question about custom printing or bulk runs?{" "}
                <Link href="/contact" className="font-semibold text-[#7dd3fc] underline">
                  Send us a message
                </Link>
                .
              </p>
            )}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-[#cbd5e1] sm:flex-row">
          <p>© {new Date().getFullYear()} {settings?.storeName || "PrintWibe"}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link href="/terms" className="transition-colors hover:text-white">
              Terms
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-white">
              Privacy
            </Link>
            <Link href="/shipping" className="transition-colors hover:text-white">
              Shipping
            </Link>
            <Link href="/returns" className="transition-colors hover:text-white">
              Returns
            </Link>
            <CookieSettingsButton className="transition-colors hover:text-white" />
          </div>
        </div>
      </div>
    </footer>
  );
}

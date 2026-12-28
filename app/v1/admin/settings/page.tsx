"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Store,
  CreditCard,
  FileText,
  ExternalLink,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { LegalPage, LegalPageType } from "@/lib/types";

type SettingsTab = "store" | "payments" | "legal";

const LEGAL_TABS: Array<{ key: LegalPageType; label: string; publicHref: string }> = [
  { key: "terms", label: "Terms & Conditions", publicHref: "/terms" },
  { key: "privacy", label: "Privacy Policy", publicHref: "/privacy" },
  { key: "shipping", label: "Shipping Policy", publicHref: "/shipping" },
  { key: "returns", label: "Returns & Refunds", publicHref: "/returns" },
];

function AdminSettingsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get("tab");
  const initialTab: SettingsTab =
    tabParam === "payments" || tabParam === "legal" ? tabParam : "store";

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Store Info state
  const [store, setStore] = useState({
    storeName: "PrintWibe",
    logoUrl: "",
    adminEmail: "",
    supportEmail: "",
    phone: "",
    whatsappNumber: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    postalCode: "",
    businessHours: "",
    aboutUs: "",
    shippingCost: "0",
    freeShippingThreshold: "",
    lowStockThreshold: "5",
    currency: "INR",
    socialMedia: {
      facebook: "",
      twitter: "",
      instagram: "",
      linkedin: "",
    },
  });

  // Payment Settings state (Razorpay & COD only)
  const [payments, setPayments] = useState({
    razorpayEnabled: true,
    codEnabled: true,
  });

  // Legal Pages state
  const [activeLegalType, setActiveLegalType] = useState<LegalPageType>("terms");
  const [legalDrafts, setLegalDrafts] = useState<
    Record<LegalPageType, { title: string; content: string; version?: number; updatedAt?: string }>
  >({
    terms: { title: "Terms & Conditions", content: "" },
    privacy: { title: "Privacy Policy", content: "" },
    shipping: { title: "Shipping Policy", content: "" },
    returns: { title: "Returns & Refunds Policy", content: "" },
  });

  useEffect(() => {
    if (tabParam === "payments" || tabParam === "legal" || tabParam === "store") {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      try {
        const [storeRes, payRes, legalRes] = await Promise.all([
          fetch("/api/v1/admin/settings"),
          fetch("/api/v1/admin/payment-settings"),
          fetch("/api/v1/admin/legal-pages"),
        ]);

        if (storeRes.ok) {
          const data = await storeRes.json();
          const s = data.settings || {};
          setStore({
            storeName: s.storeName || "PrintWibe",
            logoUrl: s.logoUrl || "",
            adminEmail: s.adminEmail || "",
            supportEmail: s.supportEmail || "",
            phone: s.phone || "",
            whatsappNumber: s.whatsappNumber || "",
            address: s.address || "",
            city: s.city || "",
            state: s.state || "",
            country: s.country || "India",
            postalCode: s.postalCode || "",
            businessHours: s.businessHours || "",
            aboutUs: s.aboutUs || "",
            shippingCost: String(s.shippingCost ?? 0),
            freeShippingThreshold:
              s.freeShippingThreshold !== undefined && s.freeShippingThreshold !== null
                ? String(s.freeShippingThreshold)
                : "",
            lowStockThreshold: String(s.lowStockThreshold ?? 5),
            currency: s.currency || "INR",
            socialMedia: {
              facebook: s.socialMedia?.facebook || "",
              twitter: s.socialMedia?.twitter || "",
              instagram: s.socialMedia?.instagram || "",
              linkedin: s.socialMedia?.linkedin || "",
            },
          });
        }

        if (payRes.ok) {
          const p = await payRes.json();
          setPayments({
            razorpayEnabled: p?.razorpay?.enabled ?? true,
            codEnabled: p?.cod?.enabled ?? true,
          });
        }

        if (legalRes.ok) {
          const l = await legalRes.json();
          const pages: LegalPage[] = l.legalPages || [];
          setLegalDrafts((prev) => {
            const next = { ...prev };
            for (const page of pages) {
              if (
                page.type === "terms" ||
                page.type === "privacy" ||
                page.type === "shipping" ||
                page.type === "returns"
              ) {
                next[page.type] = {
                  title: page.title || prev[page.type].title,
                  content: page.content || "",
                  version: page.version,
                  updatedAt: page.updatedAt
                    ? new Date(page.updatedAt).toLocaleDateString("en-IN")
                    : undefined,
                };
              }
            }
            return next;
          });
        }
      } catch (err) {
        console.error("Failed loading settings:", err);
        setMessage({ type: "error", text: "Failed to load settings." });
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, []);

  const flash = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    if (type === "success") {
      setTimeout(() => setMessage(null), 3500);
    }
  };

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setMessage(null);
    router.replace(tab === "store" ? "/v1/admin/settings" : `/v1/admin/settings?tab=${tab}`, {
      scroll: false,
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingLogo(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Failed to upload logo");
      }
      setStore((prev) => ({ ...prev, logoUrl: data.url }));
      flash("success", "Logo uploaded. Click Save Store Info to apply.");
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to upload logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveStore = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...store,
          shippingCost: parseFloat(store.shippingCost) || 0,
          freeShippingThreshold:
            store.freeShippingThreshold.trim() === ""
              ? null
              : parseFloat(store.freeShippingThreshold) || 0,
          lowStockThreshold: parseInt(store.lowStockThreshold, 10) || 0,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save store settings");
      }
      flash("success", "Store info saved successfully.");
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to save store info.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayments = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/admin/payment-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay: { enabled: payments.razorpayEnabled },
          cod: { enabled: payments.codEnabled },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save payment settings");
      }
      flash("success", "Payment methods updated.");
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to save payment methods.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLegal = async () => {
    const draft = legalDrafts[activeLegalType];
    if (!draft.title.trim() || !draft.content.trim()) {
      flash("error", "Please enter both a title and content before saving.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/admin/legal-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: activeLegalType,
          title: draft.title.trim(),
          content: draft.content,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save legal page");

      setLegalDrafts((prev) => ({
        ...prev,
        [activeLegalType]: {
          ...prev[activeLegalType],
          version: data.legalPage?.version,
          updatedAt: data.legalPage?.updatedAt
            ? new Date(data.legalPage.updatedAt).toLocaleDateString("en-IN")
            : undefined,
        },
      }));
      flash("success", `${draft.title} saved and published.`);
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to save legal page.");
    } finally {
      setSaving(false);
    }
  };

  const appendLegalSnippet = (snippet: string) => {
    setLegalDrafts((prev) => {
      const current = prev[activeLegalType].content;
      const separator = current.trim().length > 0 ? "\n\n" : "";
      return {
        ...prev,
        [activeLegalType]: {
          ...prev[activeLegalType],
          content: `${current}${separator}${snippet}`,
        },
      };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Manage store details, shipping thresholds, payment options, and legal policies.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[#e2e8f0] overflow-x-auto">
        {[
          { key: "store" as SettingsTab, label: "Store Info", icon: Store },
          { key: "payments" as SettingsTab, label: "Payment Methods", icon: CreditCard },
          { key: "legal" as SettingsTab, label: "Legal Pages", icon: FileText },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => switchTab(tab.key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                active
                  ? "border-[#009fe3] text-[#0f2744]"
                  : "border-transparent text-[#64748b] hover:text-[#0f2744]"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Tab 1: Store Info */}
      {activeTab === "store" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#0f2744]">
                Business & Contact
              </h2>
              <div>
                <Label className="text-sm text-[#0f172a]">Store Name</Label>
                <Input
                  className="mt-1.5 border-[#e2e8f0]"
                  value={store.storeName}
                  onChange={(e) => setStore({ ...store, storeName: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-sm text-[#0f172a]">Store Logo</Label>
                <div className="mt-1.5 flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={store.logoUrl || "/brand/logo-emblem.png"}
                      alt="Store logo preview"
                      className="h-full w-full object-contain p-1"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-medium text-[#0f2744] hover:bg-[#f1f5f9]">
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={uploadingLogo}
                        onChange={handleLogoUpload}
                      />
                    </label>
                    {store.logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs text-[#64748b] hover:text-rose-600"
                        onClick={() => setStore({ ...store, logoUrl: "" })}
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Reset
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-[#64748b]">
                  Recommended: 512 × 512 px (1:1 square, transparent PNG) · PNG, JPG, or WEBP (max 5 MB). Uses the default PrintWibe emblem when empty.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">Admin Email</Label>
                  <Input
                    type="email"
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.adminEmail}
                    onChange={(e) => setStore({ ...store, adminEmail: e.target.value })}
                    placeholder="owner@printwibe.com"
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">Support Email</Label>
                  <Input
                    type="email"
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.supportEmail}
                    onChange={(e) => setStore({ ...store, supportEmail: e.target.value })}
                    placeholder="support@printwibe.com"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">Phone (optional)</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.phone}
                    onChange={(e) => setStore({ ...store, phone: e.target.value })}
                    placeholder="+91 ..."
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">WhatsApp Number (optional)</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.whatsappNumber}
                    onChange={(e) => setStore({ ...store, whatsappNumber: e.target.value })}
                    placeholder="919876543210"
                  />
                  <p className="mt-1 text-[11px] text-[#64748b]">
                    Shown on storefront floating button when filled.
                  </p>
                </div>
              </div>
              <div>
                <Label className="text-sm text-[#0f172a]">Business Hours</Label>
                <Input
                  className="mt-1.5 border-[#e2e8f0]"
                  value={store.businessHours}
                  onChange={(e) => setStore({ ...store, businessHours: e.target.value })}
                  placeholder="Mon–Sat, 10:00 AM – 7:00 PM IST"
                />
              </div>
            </section>

            <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#0f2744]">
                Address & Shipping Rules
              </h2>
              <div>
                <Label className="text-sm text-[#0f172a]">Address (optional)</Label>
                <Input
                  className="mt-1.5 border-[#e2e8f0]"
                  value={store.address}
                  onChange={(e) => setStore({ ...store, address: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">City (optional)</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.city}
                    onChange={(e) => setStore({ ...store, city: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">State (optional)</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.state}
                    onChange={(e) => setStore({ ...store, state: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">PIN Code (optional)</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.postalCode}
                    onChange={(e) => setStore({ ...store, postalCode: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">Country</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.country}
                    onChange={(e) => setStore({ ...store, country: e.target.value })}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#e2e8f0] grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">Flat Shipping (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    className="mt-1.5 border-[#e2e8f0] tabular-nums"
                    value={store.shippingCost}
                    onChange={(e) => setStore({ ...store, shippingCost: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">Free Above (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    className="mt-1.5 border-[#e2e8f0] tabular-nums"
                    placeholder="Optional"
                    value={store.freeShippingThreshold}
                    onChange={(e) =>
                      setStore({ ...store, freeShippingThreshold: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">Low-Stock Alert</Label>
                  <Input
                    type="number"
                    min="0"
                    className="mt-1.5 border-[#e2e8f0] tabular-nums"
                    value={store.lowStockThreshold}
                    onChange={(e) =>
                      setStore({ ...store, lowStockThreshold: e.target.value })
                    }
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#64748b]">
                Listed INR prices are GST-inclusive. Free shipping is evaluated on the post-discount subtotal including customization fees.
              </p>
            </section>

            <section className="lg:col-span-2 rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#0f2744]">
                About & Social Links
              </h2>
              <div>
                <Label className="text-sm text-[#0f172a]">About Us</Label>
                <Textarea
                  rows={3}
                  className="mt-1.5 border-[#e2e8f0]"
                  value={store.aboutUs}
                  onChange={(e) => setStore({ ...store, aboutUs: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-[#0f172a]">Instagram URL</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.socialMedia.instagram}
                    onChange={(e) =>
                      setStore({
                        ...store,
                        socialMedia: { ...store.socialMedia, instagram: e.target.value },
                      })
                    }
                    placeholder="https://instagram.com/..."
                  />
                </div>
                <div>
                  <Label className="text-sm text-[#0f172a]">Facebook URL</Label>
                  <Input
                    className="mt-1.5 border-[#e2e8f0]"
                    value={store.socialMedia.facebook}
                    onChange={(e) =>
                      setStore({
                        ...store,
                        socialMedia: { ...store.socialMedia, facebook: e.target.value },
                      })
                    }
                    placeholder="https://facebook.com/..."
                  />
                </div>
              </div>
            </section>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleSaveStore}
              disabled={saving}
              className="bg-[#0369a1] hover:bg-[#075985] text-white"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              {saving ? "Saving..." : "Save Store Info"}
            </Button>
          </div>
        </div>
      )}

      {/* Tab 2: Payment Methods */}
      {activeTab === "payments" && (
        <div className="max-w-2xl space-y-4">
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#0f2744]">
                Checkout Payment Methods
              </h2>
              <p className="text-xs text-[#64748b] mt-0.5">
                PrintWibe supports online payments via Razorpay (UPI, Cards, Net Banking & Wallets) and Cash on Delivery.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#e2e8f0] p-4">
              <div>
                <p className="text-sm font-semibold text-[#0f172a]">
                  Razorpay (UPI, Cards, Net Banking & Wallets)
                </p>
                <p className="text-xs text-[#64748b] mt-0.5">
                  Instant verified online checkout. Keys are managed via server environment variables.
                </p>
              </div>
              <Switch
                checked={payments.razorpayEnabled}
                onCheckedChange={(checked) =>
                  setPayments((prev) => ({ ...prev, razorpayEnabled: checked }))
                }
                aria-label="Enable Razorpay"
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#e2e8f0] p-4">
              <div>
                <p className="text-sm font-semibold text-[#0f172a]">
                  Cash on Delivery (COD)
                </p>
                <p className="text-xs text-[#64748b] mt-0.5">
                  Allow customers to pay cash when the order is delivered.
                </p>
              </div>
              <Switch
                checked={payments.codEnabled}
                onCheckedChange={(checked) =>
                  setPayments((prev) => ({ ...prev, codEnabled: checked }))
                }
                aria-label="Enable Cash on Delivery"
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                onClick={handleSavePayments}
                disabled={saving}
                className="bg-[#0369a1] hover:bg-[#075985] text-white"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                {saving ? "Saving..." : "Save Payment Methods"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Legal Pages */}
      {activeTab === "legal" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {LEGAL_TABS.map((item) => {
              const active = activeLegalType === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveLegalType(item.key);
                    setMessage(null);
                  }}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "border-[#0f2744] bg-[#0f2744] text-white"
                      : "border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#0f2744]">
                  {LEGAL_TABS.find((t) => t.key === activeLegalType)?.label}
                </h2>
                {legalDrafts[activeLegalType].version && (
                  <p className="text-xs text-[#64748b] tabular-nums">
                    Version {legalDrafts[activeLegalType].version}
                    {legalDrafts[activeLegalType].updatedAt
                      ? ` · Updated ${legalDrafts[activeLegalType].updatedAt}`
                      : ""}
                  </p>
                )}
              </div>
              <Link
                href={
                  LEGAL_TABS.find((t) => t.key === activeLegalType)?.publicHref ||
                  "/terms"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0369a1] hover:underline"
              >
                Preview public page <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div>
              <Label className="text-sm text-[#0f172a]">Page Title</Label>
              <Input
                className="mt-1.5 border-[#e2e8f0]"
                value={legalDrafts[activeLegalType].title}
                onChange={(e) =>
                  setLegalDrafts((prev) => ({
                    ...prev,
                    [activeLegalType]: {
                      ...prev[activeLegalType],
                      title: e.target.value,
                    },
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-sm text-[#0f172a]">Page Content</Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => appendLegalSnippet("<h2>Section Title</h2>")}
                    className="h-7 px-2 text-xs border-[#e2e8f0] bg-white text-[#0f2744]"
                  >
                    + Heading
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => appendLegalSnippet("<p>Write your policy details here.</p>")}
                    className="h-7 px-2 text-xs border-[#e2e8f0] bg-white text-[#0f2744]"
                  >
                    + Paragraph
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      appendLegalSnippet("<ul>\n  <li>First point</li>\n  <li>Second point</li>\n</ul>")
                    }
                    className="h-7 px-2 text-xs border-[#e2e8f0] bg-white text-[#0f2744]"
                  >
                    + Bullet list
                  </Button>
                </div>
              </div>
              <Textarea
                rows={12}
                className="border-[#e2e8f0] text-sm leading-relaxed"
                value={legalDrafts[activeLegalType].content}
                onChange={(e) =>
                  setLegalDrafts((prev) => ({
                    ...prev,
                    [activeLegalType]: {
                      ...prev[activeLegalType],
                      content: e.target.value,
                    },
                  }))
                }
                placeholder="Write your policy details here, or use the quick buttons above to add headings, paragraphs, and bullet lists."
              />
              <p className="text-[11px] text-[#64748b]">
                Use the quick buttons above to insert headings, paragraphs, or bullet lists. Click Preview public page anytime to see how it looks to customers.
              </p>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleSaveLegal}
                disabled={saving}
                className="bg-[#0369a1] hover:bg-[#075985] text-white"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                {saving ? "Saving..." : "Save Policy"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
        </div>
      }
    >
      <AdminSettingsInner />
    </Suspense>
  );
}

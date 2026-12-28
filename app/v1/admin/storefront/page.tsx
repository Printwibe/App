"use client";

import { useState, useEffect } from "react";
import {
  Save,
  Loader2,
  Upload,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_ANNOUNCEMENT_BAR,
  DEFAULT_HERO,
  DEFAULT_FAQS,
  type FaqItem,
} from "@/lib/storefront";

interface AdminCategoryRow {
  _id: string;
  name: string;
  slug: string;
  imageUrl?: string;
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  productCount?: number;
}

interface AdminProductRow {
  _id: string;
  name: string;
  slug: string;
  category: string;
  images?: string[];
  basePrice: number;
  isActive: boolean;
  isFeatured?: boolean;
}

export default function AdminStorefrontPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [announcementBar, setAnnouncementBar] = useState(DEFAULT_ANNOUNCEMENT_BAR);
  const [hero, setHero] = useState(DEFAULT_HERO);
  const [faqs, setFaqs] = useState<FaqItem[]>(DEFAULT_FAQS);

  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [products, setProducts] = useState<AdminProductRow[]>([]);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      try {
        const [settingsRes, categoriesRes, productsRes] = await Promise.all([
          fetch("/api/v1/admin/settings"),
          fetch("/api/v1/admin/categories"),
          fetch("/api/v1/admin/products?limit=100"),
        ]);

        if (settingsRes.ok) {
          const data = await settingsRes.json();
          const s = data.settings || {};
          setAnnouncementBar({
            enabled:
              typeof s.announcementBar?.enabled === "boolean"
                ? s.announcementBar.enabled
                : DEFAULT_ANNOUNCEMENT_BAR.enabled,
            text: s.announcementBar?.text || DEFAULT_ANNOUNCEMENT_BAR.text,
          });
          setHero({
            headline: s.hero?.headline || DEFAULT_HERO.headline,
            subcopy: s.hero?.subcopy || DEFAULT_HERO.subcopy,
            primaryCta: s.hero?.primaryCta || DEFAULT_HERO.primaryCta,
            secondaryCta: s.hero?.secondaryCta || DEFAULT_HERO.secondaryCta,
            imageUrl: s.hero?.imageUrl || "",
          });
          setFaqs(
            Array.isArray(s.faqs) && s.faqs.length > 0 ? s.faqs : DEFAULT_FAQS
          );
        }

        if (categoriesRes.ok) {
          const catData = await categoriesRes.json();
          setCategories(catData.categories || []);
        }

        if (productsRes.ok) {
          const prodData = await productsRes.json();
          setProducts(prodData.products || []);
        }
      } catch (err) {
        console.error("Storefront controls load error:", err);
        setMessage({
          type: "error",
          text: "Could not load storefront settings.",
        });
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

  const handleSaveStorefront = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const cleanFaqs = faqs
        .map((f) => ({
          question: f.question.trim(),
          answer: f.answer.trim(),
        }))
        .filter((f) => f.question && f.answer);

      const res = await fetch("/api/v1/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcementBar,
          hero,
          faqs: cleanFaqs,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save storefront settings");
      }

      setFaqs(cleanFaqs);
      flash("success", "Storefront changes saved and live on the homepage.");
    } catch (err) {
      flash(
        "error",
        err instanceof Error ? err.message : "Failed to save storefront settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleHeroImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHero(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Image upload failed");
      setHero((prev) => ({ ...prev, imageUrl: data.url }));
      flash("success", "Hero image uploaded. Click Save Changes to publish.");
    } catch (err) {
      flash(
        "error",
        err instanceof Error ? err.message : "Could not upload hero image."
      );
    } finally {
      setUploadingHero(false);
      e.target.value = "";
    }
  };

  const toggleCategoryFeatured = async (cat: AdminCategoryRow) => {
    setTogglingId(`cat-${cat._id}`);
    const next = !cat.isFeatured;
    try {
      const res = await fetch(`/api/v1/admin/categories/${cat._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: next }),
      });
      if (!res.ok) throw new Error("Failed to update category");
      setCategories((prev) =>
        prev.map((item) =>
          item._id === cat._id ? { ...item, isFeatured: next } : item
        )
      );
    } catch {
      flash("error", "Could not update featured status for category.");
    } finally {
      setTogglingId(null);
    }
  };

  const toggleProductFeatured = async (prod: AdminProductRow) => {
    setTogglingId(`prod-${prod._id}`);
    const next = !prod.isFeatured;
    try {
      const res = await fetch(`/api/v1/admin/products/${prod._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: next }),
      });
      if (!res.ok) throw new Error("Failed to update product");
      setProducts((prev) =>
        prev.map((item) =>
          item._id === prod._id ? { ...item, isFeatured: next } : item
        )
      );
    } catch {
      flash("error", "Could not update featured status for product.");
    } finally {
      setTogglingId(null);
    }
  };

  const addFaq = () => {
    setFaqs((prev) => [...prev, { question: "", answer: "" }]);
  };

  const updateFaq = (index: number, field: "question" | "answer", value: string) => {
    setFaqs((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      )
    );
  };

  const moveFaq = (index: number, dir: -1 | 1) => {
    setFaqs((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeFaq = (index: number) => {
    setFaqs((prev) => prev.filter((_, idx) => idx !== index));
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
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            Storefront Controls
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Edit your announcement bar, hero banner, featured items, and homepage FAQs without touching code.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            asChild
            variant="outline"
            className="border-[#e2e8f0] bg-white text-[#0f2744] hover:bg-[#f1f5f9]"
          >
            <Link href="/" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-1.5" />
              View Live Site
            </Link>
          </Button>
          <Button
            onClick={handleSaveStorefront}
            disabled={saving}
            className="bg-[#0369a1] hover:bg-[#075985] text-white"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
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

      {/* Announcement Bar */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0f2744]">
              Top Announcement Bar
            </h2>
            <p className="text-xs text-[#64748b]">
              Thin navy strip displayed at the very top of every storefront page.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="announcement-enabled" className="text-xs text-[#475569]">
              {announcementBar.enabled ? "Visible" : "Hidden"}
            </Label>
            <Switch
              id="announcement-enabled"
              checked={announcementBar.enabled}
              onCheckedChange={(checked) =>
                setAnnouncementBar((prev) => ({ ...prev, enabled: checked }))
              }
            />
          </div>
        </div>
        <div>
          <Label htmlFor="announcement-text" className="text-sm font-medium text-[#0f172a]">
            Banner Text
          </Label>
          <Input
            id="announcement-text"
            className="mt-1.5 border-[#e2e8f0]"
            value={announcementBar.text}
            onChange={(e) =>
              setAnnouncementBar((prev) => ({ ...prev, text: e.target.value }))
            }
            placeholder="All-India Shipping · Razorpay & COD Available · Single & Bulk Orders"
          />
        </div>
      </section>

      {/* Hero Section */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#0f2744]">Hero Banner</h2>
          <p className="text-xs text-[#64748b]">
            Main headline, subcopy, buttons, and image shown first on the homepage.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Label htmlFor="hero-headline" className="text-sm font-medium text-[#0f172a]">
              Headline
            </Label>
            <Input
              id="hero-headline"
              className="mt-1.5 border-[#e2e8f0]"
              value={hero.headline}
              onChange={(e) =>
                setHero((prev) => ({ ...prev, headline: e.target.value }))
              }
            />
          </div>

          <div className="md:col-span-2">
            <Label htmlFor="hero-subcopy" className="text-sm font-medium text-[#0f172a]">
              Subcopy
            </Label>
            <Textarea
              id="hero-subcopy"
              rows={2}
              className="mt-1.5 border-[#e2e8f0]"
              value={hero.subcopy}
              onChange={(e) =>
                setHero((prev) => ({ ...prev, subcopy: e.target.value }))
              }
            />
          </div>

          <div>
            <Label htmlFor="hero-primary-cta" className="text-sm font-medium text-[#0f172a]">
              Primary Button Label
            </Label>
            <Input
              id="hero-primary-cta"
              className="mt-1.5 border-[#e2e8f0]"
              value={hero.primaryCta}
              onChange={(e) =>
                setHero((prev) => ({ ...prev, primaryCta: e.target.value }))
              }
            />
          </div>

          <div>
            <Label htmlFor="hero-secondary-cta" className="text-sm font-medium text-[#0f172a]">
              Secondary Button Label
            </Label>
            <Input
              id="hero-secondary-cta"
              className="mt-1.5 border-[#e2e8f0]"
              value={hero.secondaryCta}
              onChange={(e) =>
                setHero((prev) => ({ ...prev, secondaryCta: e.target.value }))
              }
            />
          </div>

          <div className="md:col-span-2">
            <Label className="text-sm font-medium text-[#0f172a]">
              Hero Image
            </Label>
            <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              {hero.imageUrl ? (
                <div className="relative h-28 w-44 rounded-lg border border-[#e2e8f0] overflow-hidden bg-[#f1f5f9] shrink-0">
                  <img
                    src={hero.imageUrl}
                    alt="Hero preview"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setHero((prev) => ({ ...prev, imageUrl: "" }))}
                    aria-label="Remove hero image"
                    className="absolute top-1.5 right-1.5 rounded-full bg-[#0f2744]/80 p-1 text-white hover:bg-[#0f2744]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="h-28 w-44 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] flex flex-col items-center justify-center gap-0.5 text-center text-xs text-[#64748b] shrink-0">
                  <span>No custom image</span>
                  <span className="text-[10px] text-[#94a3b8]">1800 × 900 px (2:1)</span>
                </div>
              )}

              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-sm font-medium text-[#0f2744] hover:bg-[#f1f5f9] transition-colors">
                    {uploadingHero ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>{uploadingHero ? "Uploading..." : "Upload Image"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={uploadingHero}
                      onChange={handleHeroImageUpload}
                    />
                  </label>
                  <span className="text-xs text-[#64748b]">
                    Recommended: 1800 × 900 px (2:1) · PNG, JPG or WEBP · max 5MB
                  </span>
                </div>
                <Input
                  placeholder="Or paste an image URL (1800 × 900 px recommended)"
                  className="border-[#e2e8f0] text-xs"
                  value={hero.imageUrl || ""}
                  onChange={(e) =>
                    setHero((prev) => ({ ...prev, imageUrl: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Categories */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0f2744]">
              Featured Categories
            </h2>
            <p className="text-xs text-[#64748b]">
              Toggle which categories are highlighted on the homepage. Changes save instantly.
            </p>
          </div>
          <Link
            href="/v1/admin/categories"
            className="text-xs font-semibold text-[#0369a1] hover:underline"
          >
            Reorder in Categories →
          </Link>
        </div>

        {categories.length === 0 ? (
          <p className="text-sm text-[#64748b]">No categories created yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#e2e8f0] p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-md bg-[#f1f5f9] overflow-hidden shrink-0 border border-[#e2e8f0]">
                    {cat.imageUrl ? (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0f172a] truncate">
                      {cat.name}
                    </div>
                    <div className="text-[11px] text-[#64748b] tabular-nums">
                      {cat.productCount ?? 0} product(s)
                      {!cat.isActive ? " · Hidden" : ""}
                    </div>
                  </div>
                </div>
                <Switch
                  checked={Boolean(cat.isFeatured)}
                  disabled={togglingId === `cat-${cat._id}`}
                  onCheckedChange={() => toggleCategoryFeatured(cat)}
                  aria-label={`Feature ${cat.name}`}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Products */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0f2744]">
              Featured Products
            </h2>
            <p className="text-xs text-[#64748b]">
              Up to 8 featured products appear on the homepage grid. Changes save instantly.
            </p>
          </div>
          <Link
            href="/v1/admin/products"
            className="text-xs font-semibold text-[#0369a1] hover:underline"
          >
            Manage Products →
          </Link>
        </div>

        {products.length === 0 ? (
          <p className="text-sm text-[#64748b]">No products created yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {products.map((prod) => (
              <div
                key={prod._id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#e2e8f0] p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-md bg-[#f1f5f9] overflow-hidden shrink-0 border border-[#e2e8f0]">
                    {prod.images?.[0] ? (
                      <img
                        src={prod.images[0]}
                        alt={prod.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0f172a] truncate">
                      {prod.name}
                    </div>
                    <div className="text-[11px] text-[#64748b] tabular-nums">
                      ₹{prod.basePrice}
                      {!prod.isActive ? " · Hidden" : ""}
                    </div>
                  </div>
                </div>
                <Switch
                  checked={Boolean(prod.isFeatured)}
                  disabled={togglingId === `prod-${prod._id}`}
                  onCheckedChange={() => toggleProductFeatured(prod)}
                  aria-label={`Feature ${prod.name}`}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* FAQ Editor */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0f2744]">
              Homepage Print Guidelines & FAQs
            </h2>
            <p className="text-xs text-[#64748b]">
              Add, edit, reorder, or remove questions shown in the homepage accordion.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addFaq}
            className="border-[#e2e8f0] text-[#0f2744] hover:bg-[#f1f5f9]"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add FAQ
          </Button>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#475569] tabular-nums">
                  Question #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-[#475569]"
                    disabled={idx === 0}
                    onClick={() => moveFaq(idx, -1)}
                    aria-label="Move FAQ up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-[#475569]"
                    disabled={idx === faqs.length - 1}
                    onClick={() => moveFaq(idx, 1)}
                    aria-label="Move FAQ down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => removeFaq(idx)}
                    aria-label="Remove FAQ"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <Input
                value={faq.question}
                onChange={(e) => updateFaq(idx, "question", e.target.value)}
                placeholder="Question"
                className="bg-white border-[#e2e8f0]"
              />
              <Textarea
                rows={2}
                value={faq.answer}
                onChange={(e) => updateFaq(idx, "answer", e.target.value)}
                placeholder="Answer"
                className="bg-white border-[#e2e8f0]"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <Button
          onClick={handleSaveStorefront}
          disabled={saving}
          className="bg-[#0369a1] hover:bg-[#075985] text-white"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
          ) : (
            <Save className="h-4 w-4 mr-1.5" />
          )}
          {saving ? "Saving..." : "Save Storefront Changes"}
        </Button>
      </div>
    </div>
  );
}

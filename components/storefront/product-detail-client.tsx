"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronRight,
  ImageIcon,
  Layers,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Sparkles,
  Truck,
  Upload,
} from "lucide-react";
import { announceAddedToCart } from "@/lib/consent";
import {
  buildBulkQuoteHref,
  getEffectiveCustomizationFee,
  getEffectiveUnitPrice,
} from "@/lib/customization";
import { formatInr, getCustomizationBadge, parseColorOption } from "@/lib/storefront";
import type { CategoryAttributeDef } from "@/lib/types";
import type { StorefrontProduct, StorefrontProductVariant } from "./types";

interface ProductDetailClientProps {
  product: StorefrontProduct;
}

function getVariantValue(variant: StorefrontProductVariant, key: string): string {
  if (variant.attributes) {
    const foundKey = Object.keys(variant.attributes).find(
      (k) => k.toLowerCase() === key.toLowerCase()
    );
    if (foundKey) return String(variant.attributes[foundKey] ?? "").trim();
  }
  const lower = key.toLowerCase();
  if (lower === "size") return (variant.size ?? "").trim();
  if (lower === "color" || lower === "color-finish") return (variant.color ?? "").trim();
  return "";
}

function valuesMatch(a: string, b: string): boolean {
  const nameA = parseColorOption(a).name.toLowerCase();
  const nameB = parseColorOption(b).name.toLowerCase();
  return a.trim().toLowerCase() === b.trim().toLowerCase() || nameA === nameB;
}

export function ProductDetailClient({ product }: ProductDetailClientProps) {
  const router = useRouter();
  const images = product.images?.length ? product.images : [];
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [buyPlain, setBuyPlain] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const categoryAttrs = product.categorySummary?.attributes ?? [];
  const resolvedMode = product.resolvedCustomizationMode;
  const customizationOptional = Boolean(product.categorySummary?.customizationOptional);
  const badge = getCustomizationBadge(resolvedMode);

  // Build ordered list of variant attribute definitions (fall back to Size/Color for legacy products)
  const variantDefs = useMemo<CategoryAttributeDef[]>(() => {
    const fromCategory = categoryAttrs.filter((a) => a.role === "variant");
    if (fromCategory.length > 0) {
      return fromCategory.filter((def) =>
        product.variants.some((v) => getVariantValue(v, def.key).length > 0)
      );
    }

    const inferred: CategoryAttributeDef[] = [];
    const seenKeys = new Set<string>();
    for (const v of product.variants) {
      if (v.attributes) {
        for (const k of Object.keys(v.attributes)) {
          if (!seenKeys.has(k.toLowerCase())) {
            seenKeys.add(k.toLowerCase());
            inferred.push({
              key: k,
              label: k.charAt(0).toUpperCase() + k.slice(1).replace(/[-_]/g, " "),
              type: k.toLowerCase().includes("color") ? "color" : "select",
              role: "variant",
              filterable: false,
              required: false,
            });
          }
        }
      }
    }
    if (inferred.length === 0) {
      if (product.variants.some((v) => v.size?.trim())) {
        inferred.push({
          key: "size",
          label: "Size",
          type: "select",
          role: "variant",
          filterable: false,
          required: false,
        });
      }
      if (product.variants.some((v) => v.color?.trim())) {
        inferred.push({
          key: "color",
          label: "Color",
          type: "color",
          role: "variant",
          filterable: false,
          required: false,
        });
      }
    }
    return inferred;
  }, [categoryAttrs, product.variants]);

  // Distinct available options per variant attribute
  const optionsByKey = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const def of variantDefs) {
      const seen = new Set<string>();
      const list: string[] = [];
      for (const v of product.variants) {
        const val = getVariantValue(v, def.key);
        if (!val) continue;
        const norm = parseColorOption(val).name.toLowerCase();
        if (!seen.has(norm)) {
          seen.add(norm);
          list.push(val);
        }
      }
      // Prefer category-defined option ordering when available (and matching hex info)
      if (def.options && def.options.length > 0) {
        const enriched = list.map((val) => {
          const fromDef = def.options!.find((o) => valuesMatch(o, val));
          return fromDef ?? val;
        });
        map[def.key] = enriched;
      } else {
        map[def.key] = list;
      }
    }
    return map;
  }, [variantDefs, product.variants]);

  // Initial selection: first in-stock variant, else first variant
  const defaultVariant = useMemo(
    () => product.variants.find((v) => v.stock > 0) ?? product.variants[0] ?? null,
    [product.variants]
  );

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (defaultVariant) {
      for (const def of variantDefs) {
        const val = getVariantValue(defaultVariant, def.key);
        if (val) {
          const matchDef = def.options?.find((o) => valuesMatch(o, val));
          initial[def.key] = matchDef ?? val;
        }
      }
    }
    return initial;
  });

  // Resolve active matching variant
  const selectedVariant = useMemo<StorefrontProductVariant | null>(() => {
    if (product.variants.length === 0) return null;
    if (variantDefs.length === 0) return product.variants[0];
    return (
      product.variants.find((v) =>
        variantDefs.every((def) => {
          const picked = selectedOptions[def.key];
          if (!picked) return true;
          const val = getVariantValue(v, def.key);
          return valuesMatch(val, picked);
        })
      ) ?? null
    );
  }, [product.variants, variantDefs, selectedOptions]);

  const isOptionAvailable = (key: string, optionValue: string): boolean => {
    return product.variants.some((v) => {
      if (v.stock <= 0) return false;
      const val = getVariantValue(v, key);
      if (!valuesMatch(val, optionValue)) return false;
      return variantDefs.every((other) => {
        if (other.key === key) return true;
        const picked = selectedOptions[other.key];
        if (!picked) return true;
        return valuesMatch(getVariantValue(v, other.key), picked);
      });
    });
  };

  const hasVariantWithOption = (key: string, optionValue: string): boolean => {
    return product.variants.some((v) => {
      const val = getVariantValue(v, key);
      return valuesMatch(val, optionValue);
    });
  };

  const handleSelectOption = (key: string, optionValue: string) => {
    setFeedback(null);
    setSelectedOptions((prev) => {
      const next = { ...prev, [key]: optionValue };
      // If exact combo doesn't exist, snap to the first variant (preferring in-stock) matching this newly picked option
      const exactMatch = product.variants.find((v) =>
        variantDefs.every((def) => {
          const p = next[def.key];
          return !p || valuesMatch(getVariantValue(v, def.key), p);
        })
      );
      if (exactMatch) return next;

      const fallback =
        product.variants.find(
          (v) => v.stock > 0 && valuesMatch(getVariantValue(v, key), optionValue)
        ) ??
        product.variants.find((v) => valuesMatch(getVariantValue(v, key), optionValue));

      if (fallback) {
        const snapped: Record<string, string> = {};
        for (const def of variantDefs) {
          const val = getVariantValue(fallback, def.key);
          if (val) {
            const matchDef = def.options?.find((o) => valuesMatch(o, val));
            snapped[def.key] = matchDef ?? val;
          }
        }
        return snapped;
      }
      return next;
    });
  };

  const unitPrice = getEffectiveUnitPrice(product.basePrice, selectedVariant);
  const effectiveCustomizationFee = getEffectiveCustomizationFee(
    resolvedMode,
    product.customizationPrice,
    buyPlain
  );
  const lineTotal = (unitPrice + effectiveCustomizationFee) * quantity;
  const stock = selectedVariant ? selectedVariant.stock : 0;
  const isOutOfStock = product.variants.length > 0 && (!selectedVariant || stock <= 0);
  const showCompareAt =
    typeof product.compareAtPrice === "number" && product.compareAtPrice > unitPrice;

  // Build spec table rows from category spec attributes + product customFields
  const specRows = useMemo(() => {
    const rows: Array<{ label: string; value: string }> = [];
    const seen = new Set<string>();
    const specDefs = categoryAttrs.filter((a) => a.role === "spec");
    const attrs = product.attributes ?? {};

    for (const def of specDefs) {
      const val = attrs[def.key];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        const formatted = def.unit ? `${val} ${def.unit}` : String(val);
        rows.push({ label: def.label, value: formatted });
        seen.add(def.label.toLowerCase());
      }
    }

    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || String(v).trim() === "") continue;
      if (specDefs.some((d) => d.key === k)) continue;
      const label = k.charAt(0).toUpperCase() + k.slice(1).replace(/[-_]/g, " ");
      if (!seen.has(label.toLowerCase())) {
        rows.push({ label, value: String(v) });
        seen.add(label.toLowerCase());
      }
    }

    for (const field of product.customFields ?? []) {
      if (field.label?.trim() && field.value?.trim()) {
        rows.push({ label: field.label.trim(), value: field.value.trim() });
      }
    }

    return rows;
  }, [categoryAttrs, product.attributes, product.customFields]);

  const bulkQuoteHref = buildBulkQuoteHref(
    product.slug,
    product.categorySummary?.slug || product.category
  );

  const customizeHref = selectedVariant?.sku
    ? `/products/${product.slug}/customize?sku=${encodeURIComponent(selectedVariant.sku)}`
    : `/products/${product.slug}/customize`;

  const handleDirectAddToCart = async () => {
    if (isOutOfStock) return;
    setIsAdding(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product._id,
          variant: {
            size: selectedVariant?.size || "",
            color: selectedVariant?.color || "",
            sku: selectedVariant?.sku || undefined,
            attributes: selectedVariant?.attributes || undefined,
          },
          quantity,
          isCustomized: false,
          buyPlain: resolvedMode !== "none" ? true : undefined,
          customizationData:
            resolvedMode !== "none"
              ? { mode: resolvedMode, buyPlain: true }
              : undefined,
        }),
      });

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error || "Could not add item to cart. Please try again.",
        });
        return;
      }

      window.dispatchEvent(new Event("cart-updated"));
      announceAddedToCart(product.slug);
      setFeedback({
        type: "success",
        message: "Added to cart.",
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while adding to cart. Please try again.",
      });
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-[#475569]"
      >
        <Link href="/" className="hover:text-[#0369a1]">
          Home
        </Link>
        <ChevronRight className="h-4 w-4 text-[#94a3b8]" aria-hidden="true" />
        <Link
          href={`/products?category=${encodeURIComponent(
            product.categorySummary?.slug || product.category
          )}`}
          className="hover:text-[#0369a1]"
        >
          {product.categorySummary?.name || product.category}
        </Link>
        <ChevronRight className="h-4 w-4 text-[#94a3b8]" aria-hidden="true" />
        <span className="truncate font-medium text-[#0f2744]">{product.name}</span>
      </nav>

      {/* Main 2-column layout */}
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Studio Image Gallery */}
        <section className="lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f1f5f9]">
            <div className="relative aspect-square w-full">
              {images[activeImageIndex] ? (
                <img
                  src={images[activeImageIndex]}
                  alt={`${product.name} — view ${activeImageIndex + 1}`}
                  fetchPriority="high"
                  className="h-full w-full object-contain object-center p-4"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#94a3b8]">
                  <ImageIcon className="h-12 w-12" aria-hidden="true" />
                  <span className="text-sm font-medium">Product preview</span>
                </div>
              )}
            </div>
          </div>

          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-2.5 sm:grid-cols-6">
              {images.map((src, idx) => {
                const isActive = idx === activeImageIndex;
                return (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`View image ${idx + 1}`}
                    aria-pressed={isActive}
                    className={`aspect-square overflow-hidden rounded-lg border bg-[#f1f5f9] p-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] ${
                      isActive
                        ? "border-[#009fe3] ring-1 ring-[#009fe3]"
                        : "border-[#e2e8f0] hover:border-[#cbd5e1]"
                    }`}
                  >
                    <img
                      src={src}
                      alt=""
                      className="h-full w-full object-contain object-center"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Product Info & Buy Box */}
        <section className="flex flex-col gap-6 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold leading-none ${badge.className}`}
              >
                {resolvedMode === "live_preview" && (
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                )}
                {resolvedMode === "upload_notes" && (
                  <Upload className="h-3 w-3" aria-hidden="true" />
                )}
                {resolvedMode === "none" && <Layers className="h-3 w-3" aria-hidden="true" />}
                {badge.label}
              </span>

              {selectedVariant?.sku && (
                <span className="tabular-nums rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
                  SKU: {selectedVariant.sku}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
              {product.name}
            </h1>

            {/* GST-inclusive Price Breakdown */}
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="tabular-nums text-2xl font-bold text-[#0369a1] sm:text-3xl">
                  {formatInr(unitPrice + effectiveCustomizationFee)}
                </span>
                {showCompareAt && (
                  <span className="tabular-nums text-sm text-[#64748b] line-through">
                    {formatInr(product.compareAtPrice!)}
                  </span>
                )}
                <span className="text-xs font-medium text-[#475569]">per unit · incl. GST</span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475569]">
                <span className="tabular-nums">Base price: {formatInr(unitPrice)}</span>
                {resolvedMode !== "none" && (
                  <span className="tabular-nums">
                    Customization:{" "}
                    {buyPlain || effectiveCustomizationFee === 0
                      ? "₹0 (plain / included)"
                      : `+${formatInr(effectiveCustomizationFee)}`}
                  </span>
                )}
                {quantity > 1 && (
                  <span className="tabular-nums font-semibold text-[#0f2744]">
                    Total ({quantity} pcs): {formatInr(lineTotal)}
                  </span>
                )}
              </div>
            </div>

            {product.description && (
              <p className="text-[15px] leading-relaxed text-[#475569]">{product.description}</p>
            )}
          </div>

          {/* Dynamic Variant Selectors */}
          {variantDefs.length > 0 && (
            <div className="space-y-4 border-t border-[#e2e8f0] pt-5">
              {variantDefs.map((def) => {
                const options = optionsByKey[def.key] ?? [];
                if (options.length === 0) return null;
                const currentVal = selectedOptions[def.key] ?? "";
                const currentLabel = parseColorOption(currentVal).name;
                const useDropdown = options.length > 10 && def.type !== "color";

                return (
                  <div key={def.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0f2744]">
                        {def.label}
                        {currentLabel && (
                          <span className="ml-2 font-normal text-[#475569]">{currentLabel}</span>
                        )}
                      </span>
                    </div>

                    {useDropdown ? (
                      <select
                        value={currentVal}
                        onChange={(e) => handleSelectOption(def.key, e.target.value)}
                        aria-label={def.label}
                        className="h-11 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
                      >
                        {options.map((opt) => {
                          const { name } = parseColorOption(opt);
                          const available = isOptionAvailable(def.key, opt);
                          return (
                            <option key={opt} value={opt} disabled={!available}>
                              {name} {!available ? "(Out of stock)" : ""}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {options.map((opt) => {
                          const { name, hex } = parseColorOption(opt);
                          const isSelected = valuesMatch(currentVal, opt);
                          const exists = hasVariantWithOption(def.key, opt);
                          const inStock = isOptionAvailable(def.key, opt);

                          if (def.type === "color") {
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleSelectOption(def.key, opt)}
                                disabled={!exists}
                                title={inStock ? name : `${name} (Out of stock)`}
                                aria-label={`${def.label}: ${name}${inStock ? "" : " (Out of stock)"}`}
                                aria-pressed={isSelected}
                                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] ${
                                  isSelected
                                    ? "border-[#009fe3] bg-[#f0f9ff] text-[#0f2744] ring-1 ring-[#009fe3]"
                                    : inStock
                                      ? "border-[#e2e8f0] bg-white text-[#0f172a] hover:border-[#cbd5e1]"
                                      : "border-[#e2e8f0] bg-[#f8fafc] text-[#94a3b8] line-through opacity-70"
                                }`}
                              >
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-[#cbd5e1]"
                                  style={{ backgroundColor: hex || "#e2e8f0" }}
                                  aria-hidden="true"
                                />
                                <span>{name}</span>
                              </button>
                            );
                          }

                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleSelectOption(def.key, opt)}
                              disabled={!exists}
                              aria-pressed={isSelected}
                              className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] ${
                                isSelected
                                  ? "border-[#009fe3] bg-[#0f2744] text-white"
                                  : inStock
                                    ? "border-[#e2e8f0] bg-white text-[#0f172a] hover:border-[#009fe3]"
                                    : "border-[#e2e8f0] bg-[#f8fafc] text-[#94a3b8] line-through opacity-70"
                              }`}
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Stock indicator */}
              <div className="flex items-center gap-2 text-sm">
                {isOutOfStock ? (
                  <span className="font-semibold text-red-700">Out of stock</span>
                ) : stock <= 5 ? (
                  <span className="tabular-nums font-medium text-amber-700">
                    Only {stock} left in stock
                  </span>
                ) : (
                  <span className="tabular-nums font-medium text-emerald-700">
                    In stock ({stock} available)
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Optional "Buy plain (no print)" toggle */}
          {resolvedMode !== "none" && customizationOptional && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 transition-colors hover:border-[#cbd5e1]">
              <input
                type="checkbox"
                checked={buyPlain}
                onChange={(e) => {
                  setBuyPlain(e.target.checked);
                  setFeedback(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#009fe3] focus:ring-[#009fe3]"
              />
              <div className="text-sm">
                <span className="font-semibold text-[#0f2744]">Buy plain (no print)</span>
                <p className="text-xs text-[#475569]">
                  Skip artwork upload and save the customization fee (₹0 extra).
                </p>
              </div>
            </label>
          )}

          {/* Quantity + Primary Actions */}
          <div className="space-y-3 border-t border-[#e2e8f0] pt-5">
            {(resolvedMode === "none" || buyPlain) && (
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-[#0f2744]">Quantity</span>
                <div className="inline-flex items-center rounded-lg border border-[#e2e8f0] bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#0f2744] hover:bg-[#f1f5f9] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums min-w-[2.5rem] text-center text-sm font-semibold text-[#0f2744]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => (stock > 0 ? Math.min(stock, q + 1) : q + 1))
                    }
                    disabled={stock > 0 && quantity >= stock}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#0f2744] hover:bg-[#f1f5f9] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {feedback && (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-red-200 bg-red-50 text-red-900"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {feedback.type === "success" && <Check className="h-4 w-4 shrink-0" />}
                  {feedback.message}
                </span>
                {feedback.type === "success" && (
                  <Link
                    href="/cart"
                    className="shrink-0 font-semibold text-[#0369a1] underline underline-offset-2"
                  >
                    View Cart
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              {resolvedMode === "none" || buyPlain ? (
                <button
                  type="button"
                  onClick={handleDirectAddToCart}
                  disabled={isOutOfStock || isAdding}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-[#475569]"
                >
                  {isAdding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="h-4 w-4" />
                  )}
                  {isOutOfStock ? "Out of Stock" : "Add to Cart"}
                </button>
              ) : (
                <Link
                  href={isOutOfStock ? "#" : customizeHref}
                  aria-disabled={isOutOfStock}
                  onClick={(e) => {
                    if (isOutOfStock) e.preventDefault();
                  }}
                  className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg px-6 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2 ${
                    isOutOfStock
                      ? "cursor-not-allowed bg-[#cbd5e1] text-[#475569]"
                      : "bg-[#0369a1] text-white hover:bg-[#075985]"
                  }`}
                >
                  {resolvedMode === "live_preview" ? (
                    <Sparkles className="h-4 w-4" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {isOutOfStock ? "Out of Stock" : "Customize & Add to Cart"}
                </Link>
              )}

              <Link
                href={bulkQuoteHref}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-[#0f2744] bg-white px-5 text-sm font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2744] focus-visible:ring-offset-2"
              >
                <Building2 className="h-4 w-4" />
                Need Bulk Pricing?
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-[#0369a1]" />
                All-India shipping
              </span>
              <span>Razorpay (UPI, Cards, Net Banking) &amp; COD</span>
            </div>
          </div>

          {/* Fixed-slot Specification Table */}
          {specRows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
              <div className="border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3">
                <h2 className="text-sm font-semibold text-[#0f2744]">Specifications</h2>
              </div>
              <dl className="divide-y divide-[#e2e8f0]">
                {specRows.map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-12 gap-2 px-4 py-2.5 text-sm"
                  >
                    <dt className="col-span-5 font-medium text-[#475569]">{row.label}</dt>
                    <dd className="col-span-7 text-[#0f172a]">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

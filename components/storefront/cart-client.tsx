"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileText,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { extractShippingConfig, formatInr } from "@/lib/storefront";
import { isPdfUpload } from "@/lib/customization";
import { useToast } from "@/hooks/use-toast";

export interface CartClientItem {
  productId: string;
  name: string;
  slug: string;
  image: string;
  variant: {
    size?: string;
    color?: string;
    sku?: string;
    attributes?: Record<string, string>;
  };
  quantity: number;
  isCustomized: boolean;
  customDesignUrl?: string;
  customizationData?: {
    mode?: string;
    placement?: string;
    notes?: string;
    buyPlain?: boolean;
    uploads?: Array<{
      url: string;
      filename: string;
      contentType?: string;
    }>;
    viewDesigns?: Record<
      string,
      { url?: string; filename?: string; contentType?: string }
    >;
  };
  unitPrice: number;
  customizationFee: number;
}

interface StoreShippingConfig {
  shippingCost: number;
  freeShippingThreshold?: number;
}

function getPreviewAsset(item: CartClientItem): {
  url?: string;
  filename?: string;
  contentType?: string;
} | null {
  const uploads = item.customizationData?.uploads;
  if (uploads && uploads.length > 0 && uploads[0]?.url) {
    return uploads[0];
  }
  const views = item.customizationData?.viewDesigns;
  if (views) {
    const first = Object.values(views).find((v) => v?.url);
    if (first?.url) return first;
  }
  if (item.customDesignUrl) {
    return { url: item.customDesignUrl, filename: "Custom artwork" };
  }
  return null;
}

function formatVariantLine(variant: CartClientItem["variant"]): string {
  if (variant.attributes && Object.keys(variant.attributes).length > 0) {
    return Object.entries(variant.attributes)
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · ");
  }
  const parts = [variant.size, variant.color].filter(Boolean);
  return parts.join(" · ") || "Standard";
}

export function CartClient() {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = useState<CartClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingIndex, setUpdatingIndex] = useState<number | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);

  const [shippingConfig, setShippingConfig] = useState<StoreShippingConfig>({
    shippingCost: 0,
  });

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount: number;
    description?: string;
  } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [applyingPromo, setApplyingPromo] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [cartRes, settingsRes] = await Promise.all([
          fetch("/api/cart", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
        ]);

        if (cartRes.status === 401) {
          setUnauthenticated(true);
          setItems([]);
        } else if (cartRes.ok) {
          const data = await cartRes.json();
          setItems(data.cart?.items ?? []);
        }

        if (settingsRes.ok) {
          const s = await settingsRes.json();
          setShippingConfig(extractShippingConfig(s));
        }
      } catch (err) {
        console.error("Failed to load cart:", err);
      } finally {
        setLoading(false);
      }
    };
    load();

    // Restore saved promo from session if present
    try {
      const saved = sessionStorage.getItem("pw_promo");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.code && typeof parsed?.discount === "number") {
          setAppliedPromo(parsed);
          setPromoInput(parsed.code);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const itemsSubtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const customizationSubtotal = items.reduce(
    (sum, item) => sum + item.customizationFee * item.quantity,
    0
  );
  const subtotal = itemsSubtotal + customizationSubtotal;
  const discount = appliedPromo ? Math.min(appliedPromo.discount, subtotal) : 0;
  const postDiscountSubtotal = Math.max(0, subtotal - discount);
  const freeThreshold = shippingConfig.freeShippingThreshold;
  const shipping =
    items.length === 0
      ? 0
      : freeThreshold !== undefined && postDiscountSubtotal >= freeThreshold
        ? 0
        : shippingConfig.shippingCost;
  const total = postDiscountSubtotal + shipping;

  const updateQuantity = async (index: number, newQty: number) => {
    setUpdatingIndex(index);
    try {
      const res = await fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIndex: index, quantity: newQty }),
      });
      if (!res.ok) throw new Error("Update failed");

      if (newQty <= 0) {
        setItems((prev) => prev.filter((_, i) => i !== index));
      } else {
        setItems((prev) =>
          prev.map((item, i) =>
            i === index ? { ...item, quantity: newQty } : item
          )
        );
      }
      window.dispatchEvent(new Event("cart-updated"));
    } catch {
      toast({
        title: "Could not update cart",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUpdatingIndex(null);
    }
  };

  const removeItem = async (index: number) => {
    setUpdatingIndex(index);
    try {
      const res = await fetch(`/api/cart?itemIndex=${index}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      setItems((prev) => prev.filter((_, i) => i !== index));
      window.dispatchEvent(new Event("cart-updated"));
      toast({ title: "Removed from cart" });
    } catch {
      toast({
        title: "Could not remove item",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUpdatingIndex(null);
    }
  };

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setPromoError("");
    setApplyingPromo(true);
    try {
      const res = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, orderValue: subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(data.error || "Invalid promo code");
        setAppliedPromo(null);
        sessionStorage.removeItem("pw_promo");
        return;
      }
      const next = {
        code: data.code,
        discount: data.discount,
        description: data.description,
      };
      setAppliedPromo(next);
      sessionStorage.setItem("pw_promo", JSON.stringify(next));
      toast({
        title: "Promo applied",
        description: `You saved ${formatInr(data.discount)} with ${data.code}.`,
      });
    } catch {
      setPromoError("Could not validate promo code.");
    } finally {
      setApplyingPromo(false);
    }
  };

  const clearPromo = () => {
    setAppliedPromo(null);
    setPromoInput("");
    setPromoError("");
    try {
      sessionStorage.removeItem("pw_promo");
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-6 py-14 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-[#0f2744]/40" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Sign in to view your cart
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Save customized items, apply promo codes, and track your orders across India.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-[#009fe3] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0284c7]"
          >
            Sign In
          </Link>
          <Link
            href="/products"
            className="inline-flex items-center justify-center rounded-lg border border-[#e2e8f0] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
          >
            Browse Products
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-6 py-16 text-center">
        <ShoppingBag className="mx-auto h-11 w-11 text-[#0f2744]/35" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Your cart is empty
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Explore custom T-shirts, mugs, sipper bottles, photoframes, and personalized gifts.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#009fe3] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0284c7]"
        >
          Shop Products
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      {/* Cart Items */}
      <div className="space-y-4 lg:col-span-2">
        {items.map((item, index) => {
          const previewAsset = getPreviewAsset(item);
          const isPdf = previewAsset ? isPdfUpload(previewAsset) : false;
          const lineTotal =
            (item.unitPrice + item.customizationFee) * item.quantity;

          return (
            <div
              key={`${item.productId}-${item.variant.sku || index}-${index}`}
              className="flex flex-col gap-4 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-start sm:p-5"
            >
              {/* Product thumbnail */}
              <Link
                href={item.slug ? `/products/${item.slug}` : "/products"}
                className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-[#e2e8f0] bg-[#f1f5f9]"
              >
                <img
                  src={item.image || "/placeholder.svg"}
                  alt={item.name}
                  className="h-full w-full object-cover"
                />
              </Link>

              {/* Details */}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={item.slug ? `/products/${item.slug}` : "/products"}
                      className="text-base font-semibold text-[#0f2744] hover:text-[#0369a1]"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      {formatVariantLine(item.variant)}
                    </p>
                    {item.variant.sku && (
                      <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">
                        SKU: {item.variant.sku}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold tabular-nums text-[#0f2744]">
                      {formatInr(lineTotal)}
                    </p>
                    <p className="text-xs tabular-nums text-[#64748b]">
                      {formatInr(item.unitPrice)} each
                      {item.customizationFee > 0
                        ? ` + ${formatInr(item.customizationFee)} print`
                        : ""}
                    </p>
                  </div>
                </div>

                {/* Customization preview strip */}
                {item.isCustomized && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] px-3 py-2">
                    {previewAsset && (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-[#e2e8f0] bg-white">
                        {isPdf ? (
                          <FileText className="h-5 w-5 text-[#0369a1]" />
                        ) : (
                          <img
                            src={previewAsset.url}
                            alt={previewAsset.filename || "Uploaded artwork"}
                            className="h-full w-full object-contain"
                          />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0369a1]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Customized
                      </span>
                      {item.customizationData?.placement && (
                        <span className="ml-2 text-[#475569]">
                          Placement: {item.customizationData.placement}
                        </span>
                      )}
                      {previewAsset?.filename && (
                        <p className="truncate text-[#475569]">
                          {previewAsset.filename}
                        </p>
                      )}
                      {item.customizationData?.notes && (
                        <p className="truncate text-[#475569]">
                          Note: {item.customizationData.notes}
                        </p>
                      )}
                    </div>
                    {item.slug && (
                      <Link
                        href={`/products/${encodeURIComponent(item.slug)}/customize?editIndex=${index}${
                          item.variant?.sku
                            ? `&sku=${encodeURIComponent(item.variant.sku)}`
                            : ""
                        }`}
                        className="shrink-0 rounded-md border border-[#009fe3] bg-white px-2.5 py-1 text-xs font-semibold text-[#0369a1] transition hover:bg-[#009fe3] hover:text-white"
                      >
                        Edit customization
                      </Link>
                    )}
                  </div>
                )}

                {/* Qty & Remove */}
                <div className="flex items-center justify-between pt-1">
                  <div className="inline-flex items-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
                    <button
                      type="button"
                      disabled={updatingIndex === index}
                      onClick={() => updateQuantity(index, item.quantity - 1)}
                      className="flex h-8 w-8 items-center justify-center text-[#0f2744] transition hover:bg-[#e2e8f0] disabled:opacity-50"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[2.25rem] text-center text-sm font-semibold tabular-nums text-[#0f2744]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={updatingIndex === index}
                      onClick={() => updateQuantity(index, item.quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center text-[#0f2744] transition hover:bg-[#e2e8f0] disabled:opacity-50"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={updatingIndex === index}
                    onClick={() => removeItem(index)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Order Summary */}
      <div className="lg:col-span-1">
        <div className="sticky top-24 space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#0f2744]">Order Summary</h2>

          {/* Promo code */}
          <div className="space-y-2">
            <label
              htmlFor="promo-code-input"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              <Tag className="h-3.5 w-3.5" />
              Promo Code
            </label>
            {appliedPromo ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                <div>
                  <p className="font-semibold text-emerald-800">
                    {appliedPromo.code}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Saved {formatInr(discount)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearPromo}
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                  aria-label="Remove promo code"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  id="promo-code-input"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="h-10 flex-1 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#009fe3] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={applyingPromo || !promoInput.trim()}
                  onClick={handleApplyPromo}
                  className="h-10 rounded-lg bg-[#0f2744] px-4 text-sm font-semibold text-white transition hover:bg-[#1e3a5f] disabled:opacity-50"
                >
                  {applyingPromo ? "…" : "Apply"}
                </button>
              </div>
            )}
            {promoError && (
              <p className="text-xs text-rose-600">{promoError}</p>
            )}
          </div>

          {/* GST-inclusive INR breakdown (NO extra tax line) */}
          <div className="space-y-2.5 border-t border-[#e2e8f0] pt-4 text-sm">
            <div className="flex justify-between text-[#475569]">
              <span>Items subtotal</span>
              <span className="font-medium tabular-nums text-[#0f172a]">
                {formatInr(itemsSubtotal)}
              </span>
            </div>

            {customizationSubtotal > 0 && (
              <div className="flex justify-between text-[#475569]">
                <span>Customization fees</span>
                <span className="font-medium tabular-nums text-[#0f172a]">
                  {formatInr(customizationSubtotal)}
                </span>
              </div>
            )}

            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promo discount</span>
                <span className="font-semibold tabular-nums">
                  −{formatInr(discount)}
                </span>
              </div>
            )}

            <div className="flex justify-between text-[#475569]">
              <span>Shipping (All-India)</span>
              <span className="font-medium tabular-nums text-[#0f172a]">
                {shipping === 0 ? (
                  <span className="text-emerald-700">Free</span>
                ) : (
                  formatInr(shipping)
                )}
              </span>
            </div>

            {freeThreshold !== undefined &&
              postDiscountSubtotal < freeThreshold &&
              shipping > 0 && (
                <p className="rounded-lg bg-[#f1f5f9] px-3 py-2 text-xs text-[#475569]">
                  Add{" "}
                  <strong className="tabular-nums text-[#0f2744]">
                    {formatInr(freeThreshold - postDiscountSubtotal)}
                  </strong>{" "}
                  more (after discounts) for free shipping.
                </p>
              )}

            <div className="flex items-baseline justify-between border-t border-[#e2e8f0] pt-3">
              <div>
                <p className="text-base font-bold text-[#0f2744]">Total</p>
                <p className="text-[11px] text-[#64748b]">
                  GST inclusive · Final amount verified at checkout
                </p>
              </div>
              <p className="text-xl font-bold tabular-nums text-[#0f2744]">
                {formatInr(total)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push("/checkout")}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#009fe3] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#0284c7]"
          >
            Proceed to Checkout
            <ArrowRight className="h-4 w-4" />
          </button>

          <Link
            href="/products"
            className="block text-center text-xs font-medium text-[#0369a1] hover:underline"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

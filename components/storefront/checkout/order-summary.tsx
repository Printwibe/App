"use client";

import { Loader2, Lock, Tag, X } from "lucide-react";
import { formatInr } from "@/lib/storefront";
import type { Checkout } from "./use-checkout";

/** Items, promo code, totals and the button that places the order. */
export function OrderSummary({ checkout }: { checkout: Checkout }) {
  const {
    items,
    submitting,
    paymentMethod,
    checkoutError,
    promoInput,
    setPromoInput,
    appliedPromo,
    promoError,
    applyingPromo,
    itemsSubtotal,
    customizationSubtotal,
    discount,
    shipping,
    total,
    noPaymentMethodsEnabled,
    handleApplyPromo,
    clearPromo,
  } = checkout;

  return (
    <div className="lg:col-span-1">
      <div className="sticky top-24 space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#0f2744]">Order Summary</h2>

        <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3 text-sm">
              <img
                src={item.image || "/placeholder.svg"}
                alt={item.name}
                className="h-12 w-12 shrink-0 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-[#0f2744]">
                  {item.name}
                </p>
                <p className="text-xs text-[#64748b]">
                  Qty {item.quantity}
                  {item.variant.sku ? ` · ${item.variant.sku}` : ""}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums text-[#0f2744]">
                {formatInr(
                  (item.unitPrice + item.customizationFee) * item.quantity
                )}
              </p>
            </div>
          ))}
        </div>

        {/* Promo code */}
        <div className="space-y-2 border-t border-[#e2e8f0] pt-4">
          <label
            htmlFor="checkout-promo"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
          >
            <Tag className="h-3.5 w-3.5" />
            Promo Code
          </label>
          {appliedPromo ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
              <span className="font-semibold text-emerald-800">
                {appliedPromo.code} (−{formatInr(discount)})
              </span>
              <button
                type="button"
                onClick={clearPromo}
                className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
                aria-label="Remove promo code"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="checkout-promo"
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Enter code"
                className="h-9 flex-1 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-xs text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={applyingPromo || !promoInput.trim()}
                onClick={handleApplyPromo}
                className="h-9 rounded-lg bg-[#0f2744] px-3 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-50"
              >
                {applyingPromo ? "…" : "Apply"}
              </button>
            </div>
          )}
          {promoError && (
            <p className="text-xs text-rose-600">{promoError}</p>
          )}
        </div>

        <div className="space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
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
            <span>Shipping</span>
            <span className="font-medium tabular-nums text-[#0f172a]">
              {shipping === 0 ? (
                <span className="text-emerald-700">Free</span>
              ) : (
                formatInr(shipping)
              )}
            </span>
          </div>

          <div className="flex items-baseline justify-between border-t border-[#e2e8f0] pt-3">
            <div>
              <p className="text-base font-bold text-[#0f2744]">Total</p>
              <p className="text-[11px] text-[#64748b]">GST inclusive</p>
            </div>
            <p className="text-xl font-bold tabular-nums text-[#0f2744]">
              {formatInr(total)}
            </p>
          </div>
        </div>

        {checkoutError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {checkoutError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || noPaymentMethodsEnabled}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing…
            </>
          ) : paymentMethod === "razorpay" ? (
            <>
              <Lock className="h-4 w-4" />
              Pay {formatInr(total)} with Razorpay
            </>
          ) : (
            <>Place COD Order ({formatInr(total)})</>
          )}
        </button>

        <p className="text-center text-[11px] text-[#64748b]">
          Final totals are verified securely on our server from live catalog prices.
        </p>
      </div>
    </div>
  );
}

"use client";

import { Banknote, CreditCard, ShieldCheck } from "lucide-react";
import type { Checkout } from "./use-checkout";

/** Choice of online payment or cash on delivery. */
export function PaymentSection({ checkout }: { checkout: Checkout }) {
  const { paymentOptions, paymentMethod, setPaymentMethod, noPaymentMethodsEnabled } = checkout;

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f1f5f9] text-[#0f2744]">
          <ShieldCheck className="h-4.5 w-4.5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[#0f2744]">
            Payment Method
          </h2>
          <p className="text-xs text-[#64748b]">
            Secure server-verified checkout. Listed prices are GST-inclusive.
          </p>
        </div>
      </div>

      {noPaymentMethodsEnabled ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Online payments and Cash on Delivery are currently paused. Please try again later or reach out via Bulk Quote.
        </div>
      ) : (
        <div className="space-y-3">
          {paymentOptions.razorpay.enabled && (
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                paymentMethod === "razorpay"
                  ? "border-[#009fe3] bg-[#f0f9ff]"
                  : "border-[#e2e8f0] bg-white hover:bg-[#f8fafc]"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="razorpay"
                checked={paymentMethod === "razorpay"}
                onChange={() => setPaymentMethod("razorpay")}
                className="mt-1 accent-[#009fe3]"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#0369a1]" />
                  <span className="text-sm font-semibold text-[#0f2744]">
                    Razorpay Secure Checkout
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#475569]">
                  Pay instantly via UPI, Credit/Debit Cards, Net Banking &amp; Wallets.
                </p>
              </div>
            </label>
          )}

          {paymentOptions.cod.enabled && (
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                paymentMethod === "cod"
                  ? "border-[#009fe3] bg-[#f0f9ff]"
                  : "border-[#e2e8f0] bg-white hover:bg-[#f8fafc]"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="cod"
                checked={paymentMethod === "cod"}
                onChange={() => setPaymentMethod("cod")}
                className="mt-1 accent-[#009fe3]"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-[#0f2744]" />
                  <span className="text-sm font-semibold text-[#0f2744]">
                    Cash on Delivery (COD)
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#475569]">
                  Pay with cash when your order arrives at your doorstep.
                </p>
              </div>
            </label>
          )}
        </div>
      )}
    </section>
  );
}

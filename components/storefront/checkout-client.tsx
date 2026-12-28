"use client";

import Link from "next/link";
import { Loader2, Lock, ShoppingBag } from "lucide-react";
import { useCheckout } from "./checkout/use-checkout";
import { AddressSection } from "./checkout/address-section";
import { PaymentSection } from "./checkout/payment-section";
import { OrderSummary } from "./checkout/order-summary";

export function CheckoutClient() {
  const checkout = useCheckout();
  const { items, loading, unauthenticated, handlePlaceOrder } = checkout;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-white px-6 py-14 text-center">
        <Lock className="mx-auto h-10 w-10 text-[#0f2744]/40" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Sign in to checkout
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Sign in or create an account to complete your PrintWibe order.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login"
            className="rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-[#e2e8f0] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-white px-6 py-14 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-[#0f2744]/40" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Your cart is empty
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Add products to your cart before proceeding to checkout.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex items-center rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handlePlaceOrder}
      className="grid grid-cols-1 gap-8 lg:grid-cols-3"
    >
      {/* Left: Address & Payment */}
      <div className="space-y-6 lg:col-span-2">
        {/* All-India Shipping Address */}
        <AddressSection checkout={checkout} />

        {/* Payment Method — ONLY Razorpay & Cash on Delivery */}
        <PaymentSection checkout={checkout} />
      </div>

      {/* Right: Summary */}
      <OrderSummary checkout={checkout} />
    </form>
  );
}

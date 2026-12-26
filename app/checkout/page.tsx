import type { Metadata } from "next";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CheckoutClient } from "@/components/storefront/checkout-client";

export const metadata: Metadata = {
  title: "Checkout | PrintWibe",
  description: "Complete your PrintWibe order securely with Razorpay or Cash on Delivery.",
};

export default function CheckoutPage() {
  return (
    <StorefrontShell>
      <div className="bg-[#f1f5f9]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
              Checkout
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              All-India delivery · GST-inclusive INR pricing · Razorpay &amp; Cash on Delivery.
            </p>
          </div>
          <CheckoutClient />
        </div>
      </div>
    </StorefrontShell>
  );
}

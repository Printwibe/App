import type { Metadata } from "next";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { CartClient } from "@/components/storefront/cart-client";

export const metadata: Metadata = {
  title: "Shopping Cart | PrintWibe",
  description: "Review your customized products, apply promo codes, and proceed to GST-inclusive checkout.",
};

export default function CartPage() {
  return (
    <StorefrontShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            All listed INR prices are GST-inclusive. Shipping and discounts are confirmed at checkout.
          </p>
        </div>
        <CartClient />
      </div>
    </StorefrontShell>
  );
}

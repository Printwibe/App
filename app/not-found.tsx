import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontShell } from "@/components/storefront/storefront-shell";

export const metadata: Metadata = { title: "Page Not Found" };

export default function NotFound() {
  return (
    <StorefrontShell>
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6 lg:py-28">
        <p className="text-sm font-semibold text-[#0369a1]">404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
          We could not find this page
        </h1>
        <p className="mt-3 text-sm text-[#475569] sm:text-base">
          The link may be old, or the product may no longer be available.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/products"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985]"
          >
            Shop Products
          </Link>
          <Link
            href="/contact"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-[#0f2744] bg-white px-6 text-sm font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9]"
          >
            Contact Us
          </Link>
        </div>
      </div>
    </StorefrontShell>
  );
}

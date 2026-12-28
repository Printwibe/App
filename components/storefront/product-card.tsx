import Link from "next/link";
import { ImageIcon } from "lucide-react";
import { formatInr, getCustomizationBadge } from "@/lib/storefront";
import type { StorefrontProduct } from "./types";

interface ProductCardProps {
  product: StorefrontProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const badge = getCustomizationBadge(product.resolvedCustomizationMode);
  const imageUrl = product.images?.[0] || "";
  const showCompareAt =
    typeof product.compareAtPrice === "number" && product.compareAtPrice > product.basePrice;
  const ctaLabel =
    product.resolvedCustomizationMode === "live_preview"
      ? "Customize"
      : product.resolvedCustomizationMode === "upload_notes"
        ? "Design Now"
        : "View Product";

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#e2e8f0] bg-white transition-all hover:border-[#cbd5e1] hover:shadow-sm">
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-[#f1f5f9]"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product.name}
            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#94a3b8]">
            <ImageIcon className="h-8 w-8" aria-hidden="true" />
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/products/${product.slug}`}
            className="line-clamp-2 text-[15px] font-semibold leading-snug text-[#0f2744] transition-colors hover:text-[#0369a1]"
          >
            {product.name}
          </Link>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="tabular-nums text-[15px] font-bold text-[#0369a1]">
              {formatInr(product.basePrice)}
            </span>
            {showCompareAt && (
              <span className="tabular-nums text-xs text-[#64748b] line-through">
                {formatInr(product.compareAtPrice!)}
              </span>
            )}
            <span className="text-[11px] font-medium text-[#475569]">incl. GST</span>
          </div>

          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="mt-1 inline-flex h-9 w-full items-center justify-center rounded-lg border border-[#009fe3] bg-white px-3 text-sm font-semibold text-[#0369a1] transition-colors hover:bg-[#0369a1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-1"
        >
          {ctaLabel}
        </Link>
      </div>
    </article>
  );
}

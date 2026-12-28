"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft, ImageIcon } from "lucide-react";
import { formatInr, getCustomizationBadge } from "@/lib/storefront";
import type { InitialCustomizationData } from "./customizer/customization-data";
import type { CustomizerClientProps } from "./customizer/use-customizer";
import { useCustomizer } from "./customizer/use-customizer";
import { LivePreviewEditor } from "./customizer/live-preview-editor";
import { ArtworkUpload } from "./customizer/artwork-upload";
import { CustomizerOptions } from "./customizer/customizer-options";

export type { InitialCustomizationData };

export function CustomizerClient(props: CustomizerClientProps) {
  const customizer = useCustomizer(props);
  const {
    product,
    resolvedMode,
    customizationOptional,
    buyPlain,
    setBuyPlain,
    uploadError,
    setUploadError,
    setSubmitError,
    totalUnitPrice,
  } = customizer;
  const badge = getCustomizationBadge(resolvedMode);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/products/${product.slug}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#0f2744] transition-colors hover:bg-[#f1f5f9]"
            aria-label="Back to product"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-[#0f2744] sm:text-xl">{product.name}</h1>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-[#475569]">
              {resolvedMode === "live_preview"
                ? "Upload PNG, JPG, JPEG, or SVG and position it inside the printable area."
                : resolvedMode === "upload_notes"
                  ? "Upload your artwork (PNG, JPG, JPEG, SVG, or PDF) with placement instructions."
                  : "Select your variant and quantity to add to cart."}
            </p>
          </div>
        </div>

        <div className="tabular-nums text-right">
          <div className="text-xs text-[#475569]">Unit price (incl. GST)</div>
          <div className="text-lg font-bold text-[#0369a1]">{formatInr(totalUnitPrice)}</div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Workspace / Upload Area */}
        <section className="space-y-4 lg:col-span-7">
          {/* Optional "Buy plain" toggle */}
          {resolvedMode !== "none" && customizationOptional && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 transition-colors hover:border-[#cbd5e1]">
              <input
                type="checkbox"
                checked={buyPlain}
                onChange={(e) => {
                  setBuyPlain(e.target.checked);
                  setSubmitError(null);
                  setUploadError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#009fe3] focus:ring-[#009fe3]"
              />
              <div>
                <span className="text-sm font-semibold text-[#0f2744]">Buy plain (no print)</span>
                <p className="text-xs text-[#475569]">
                  Skip uploading artwork — customization fee drops to ₹0.
                </p>
              </div>
            </label>
          )}

          {buyPlain || resolvedMode === "none" ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f1f5f9] p-8 text-center">
              {product.images?.[0] ? (
                <img
                  src={product.images[0]}
                  alt={product.name}
                  className="mb-4 max-h-72 w-auto rounded-lg object-contain"
                />
              ) : (
                <ImageIcon className="mb-3 h-12 w-12 text-[#94a3b8]" />
              )}
              <p className="text-sm font-semibold text-[#0f2744]">
                {buyPlain ? "Plain item selected (no print)" : "Standard ready-to-ship item"}
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Customization fee: <span className="tabular-nums font-semibold">₹0</span>
              </p>
            </div>
          ) : resolvedMode === "live_preview" ? (
            <LivePreviewEditor customizer={customizer} />
          ) : (
            <ArtworkUpload customizer={customizer} />
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </section>

        {/* Right: Controls & Order Summary */}
        <CustomizerOptions customizer={customizer} />
      </div>
    </div>
  );
}

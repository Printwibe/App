"use client";

import { AlertCircle, Loader2, Minus, Plus, ShoppingCart, Sparkles } from "lucide-react";
import { getEffectiveUnitPrice } from "@/lib/customization";
import { formatInr } from "@/lib/storefront";
import { formatVariantLabel } from "./customization-data";
import type { Customizer } from "./use-customizer";

const PLACEMENT_OPTIONS = ["Front", "Back", "Wrap", "Custom"] as const;

/** Variant, placement, notes, quantity, price and the add to cart button. */
export function CustomizerOptions({ customizer }: { customizer: Customizer }) {
  const {
    product,
    editItemIndex,
    fileInputRef,
    resolvedMode,
    setSelectedSku,
    selectedVariant,
    activeView,
    buyPlain,
    quantity,
    setQuantity,
    notes,
    setNotes,
    placementLabel,
    setPlacementLabel,
    isUploading,
    isSubmitting,
    submitError,
    activeArtwork,
    unitPrice,
    customizationFee,
    totalPrice,
    stock,
    isOutOfStock,
    handleSubmit,
  } = customizer;

  return (
    <aside className="space-y-5 lg:col-span-5">
      <div className="space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-5">
        {/* Upload button shortcut for live_preview */}
        {resolvedMode === "live_preview" && !buyPlain && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#009fe3] bg-[#f0f9ff] px-4 text-sm font-semibold text-[#0369a1] transition-colors hover:bg-[#0369a1] hover:text-white disabled:opacity-50"
            >
              {isUploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {activeArtwork ? `Replace ${activeView.label} Artwork` : `Upload ${activeView.label} Image`}
            </button>
            <p className="text-[11px] text-[#475569]">
              Accepted for Live Preview: PNG, JPG, JPEG, SVG (max 10 MB). PDFs are supported on
              Upload &amp; Notes products.
            </p>
          </div>
        )}

        {/* Variant selector */}
        {product.variants.length > 0 && (
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#0f2744]">Variant</span>
            <select
              value={selectedVariant?.sku || ""}
              onChange={(e) => setSelectedSku(e.target.value)}
              className="h-11 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
            >
              {product.variants.map((v) => (
                <option key={v.sku} value={v.sku} disabled={v.stock <= 0}>
                  {formatVariantLabel(v)} — {formatInr(getEffectiveUnitPrice(product.basePrice, v))}
                </option>
              ))}
            </select>
            {selectedVariant?.sku && (
              <p className="tabular-nums text-[11px] text-[#475569]">
                SKU: {selectedVariant.sku} · {stock > 0 ? `${stock} in stock` : "Out of stock"}
              </p>
            )}
          </label>
        )}

        {/* Placement selector (upload_notes mode) */}
        {resolvedMode === "upload_notes" && !buyPlain && (
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#0f2744]">Placement</span>
            <select
              value={placementLabel}
              onChange={(e) => setPlacementLabel(e.target.value)}
              className="h-11 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
            >
              {PLACEMENT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Printing notes */}
        {resolvedMode !== "none" && !buyPlain && (
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#0f2744]">
              Printing instructions <span className="font-normal text-[#64748b]">(optional)</span>
            </span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Share text to add, exact placement preferences, or color matching notes..."
              className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
            />
          </label>
        )}

        {/* Quantity (hidden when editing existing cart item) */}
        {editItemIndex === null && (
          <div className="flex items-center justify-between border-t border-[#e2e8f0] pt-4">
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

        {/* Price Summary */}
        <div className="space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
          <div className="flex justify-between text-[#475569]">
            <span>Base / Variant price</span>
            <span className="tabular-nums">{formatInr(unitPrice)}</span>
          </div>
          <div className="flex justify-between text-[#475569]">
            <span>Customization fee</span>
            <span className="tabular-nums">
              {customizationFee === 0 ? "₹0" : `+${formatInr(customizationFee)}`}
            </span>
          </div>
          <div className="flex justify-between border-t border-[#e2e8f0] pt-2 text-base font-bold text-[#0f2744]">
            <span>Total (incl. GST)</span>
            <span className="tabular-nums text-[#0369a1]">{formatInr(totalPrice)}</span>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={isSubmitting || isUploading || isOutOfStock}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-[#475569]"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShoppingCart className="h-4 w-4" />
          )}
          {isOutOfStock
            ? "Out of Stock"
            : editItemIndex !== null
              ? "Save Customization"
              : buyPlain || resolvedMode === "none"
                ? "Add to Cart"
                : "Add Customized Item to Cart"}
        </button>
      </div>
    </aside>
  );
}

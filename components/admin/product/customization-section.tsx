"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomizationMode } from "@/lib/types";
import type { CategoryTemplate } from "./product-form-data";
import { MODE_LABELS } from "./product-form-data";

/** Step 5: how customers customize this product, and the fee. */
export function CustomizationSection({
  selectedCategory,
  resolvedMode,
  customizationModeOverride,
  setCustomizationModeOverride,
  customizationPrice,
  setCustomizationPrice,
}: {
  selectedCategory: CategoryTemplate | null;
  resolvedMode: CustomizationMode;
  customizationModeOverride: string;
  setCustomizationModeOverride: (mode: string) => void;
  customizationPrice: string;
  setCustomizationPrice: (price: string) => void;
}) {
  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white tabular-nums">
          5
        </span>
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">Customization</h3>
          <p className="text-xs text-[#64748b]">
            Inherits the category default automatically. Override only when this item behaves differently.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cust-mode" className="text-[#0f2744]">
            Customization Mode
          </Label>
          <select
            id="cust-mode"
            value={customizationModeOverride}
            onChange={(e) => setCustomizationModeOverride(e.target.value)}
            className="flex h-10 w-full rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none"
          >
            <option value="default">
              Use category default
              {selectedCategory ? ` (${MODE_LABELS[selectedCategory.customizationMode]})` : ""}
            </option>
            <option value="live_preview">Override: Live Preview (mockup canvas)</option>
            <option value="upload_notes">Override: Upload &amp; Notes</option>
            <option value="none">Override: Buy Plain (no customization)</option>
          </select>
          <p className="text-xs text-[#64748b]">
            Effective mode: <strong className="text-[#0f2744]">{MODE_LABELS[resolvedMode]}</strong>
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cust-price" className="text-[#0f2744]">
            Extra Customization Fee (₹)
          </Label>
          <Input
            id="cust-price"
            type="number"
            min="0"
            step="0.01"
            value={customizationPrice}
            onChange={(e) => setCustomizationPrice(e.target.value)}
            disabled={resolvedMode === "none"}
            className="border-[#e2e8f0] bg-[#f8fafc] tabular-nums"
          />
          {selectedCategory && selectedCategory.defaultCustomizationPrice > 0 && (
            <p className="text-xs text-[#64748b] tabular-nums">
              Category default fee: ₹{selectedCategory.defaultCustomizationPrice}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

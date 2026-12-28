"use client";

import type { Dispatch, SetStateAction } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { CategoryFormData } from "./category-form-data";

/** How customers customize products in this category. */
export function CustomizationSection({
  form,
  setForm,
}: {
  form: CategoryFormData;
  setForm: Dispatch<SetStateAction<CategoryFormData>>;
}) {
  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
      <div>
        <h3 className="text-base font-semibold text-[#0f2744]">How customers customize</h3>
        <p className="text-sm text-[#475569]">
          This sets the default experience for products in this category. You can still override it on any individual product.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {(
          [
            {
              value: "none" as const,
              title: "Buy Plain",
              desc: "No artwork upload. Customers pick options and order directly.",
            },
            {
              value: "upload_notes" as const,
              title: "Upload & Notes",
              desc: "Customers upload a file (PNG, JPG, SVG, PDF) and add placement notes.",
            },
            {
              value: "live_preview" as const,
              title: "Live Preview",
              desc: "Customers place and resize their artwork right on a product mockup.",
            },
          ] as const
        ).map((opt) => {
          const active = form.customizationMode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, customizationMode: opt.value }))}
              className={`text-left rounded-lg border p-4 transition-colors ${
                active
                  ? "border-[#009fe3] bg-[#f0f9ff]"
                  : "border-[#e2e8f0] bg-white hover:bg-[#f8fafc]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#0f2744]">{opt.title}</span>
                <span
                  className={`h-4 w-4 rounded-full border-2 ${
                    active ? "border-[#009fe3] bg-[#009fe3]" : "border-[#cbd5e1]"
                  }`}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">{opt.desc}</p>
            </button>
          );
        })}
      </div>

      {form.customizationMode !== "none" && (
        <div className="grid gap-5 sm:grid-cols-2 pt-2">
          <label className="flex items-center gap-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3.5 cursor-pointer">
            <Switch
              checked={form.customizationOptional}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, customizationOptional: checked }))
              }
            />
            <div>
              <div className="text-sm font-medium text-[#0f172a]">Allow buying plain</div>
              <div className="text-xs text-[#475569]">
                Let shoppers skip uploading artwork if they want the blank item.
              </div>
            </div>
          </label>

          <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3.5 space-y-1.5">
            <Label htmlFor="cat-fee" className="text-sm font-medium text-[#0f172a]">
              Default extra customization fee (₹)
            </Label>
            <Input
              id="cat-fee"
              type="number"
              min={0}
              step={1}
              value={form.defaultCustomizationPrice}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  defaultCustomizationPrice: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="bg-white border-[#e2e8f0] tabular-nums"
            />
          </div>
        </div>
      )}
    </section>
  );
}

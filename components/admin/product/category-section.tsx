"use client";

import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import type { CategoryAttributeDef } from "@/lib/types";
import type { CategoryTemplate } from "./product-form-data";
import { MODE_LABELS } from "./product-form-data";

/** Step 1: pick the category, which decides the fields below. */
export function CategorySection({
  categories,
  loadingCategories,
  categoryId,
  setCategoryId,
  selectedCategory,
  specFields,
  variantFields,
}: {
  categories: CategoryTemplate[];
  loadingCategories: boolean;
  categoryId: string;
  setCategoryId: (id: string) => void;
  selectedCategory: CategoryTemplate | null;
  specFields: CategoryAttributeDef[];
  variantFields: CategoryAttributeDef[];
}) {
  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white tabular-nums">
          1
        </span>
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">Pick Category</h3>
          <p className="text-xs text-[#64748b]">
            Choosing a category loads its exact Specification and Variant fields below.
          </p>
        </div>
      </div>

      {loadingCategories ? (
        <div className="flex items-center gap-2 text-sm text-[#64748b] py-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#009fe3]" />
          Loading categories...
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="product-category" className="text-[#0f2744]">
              Category
            </Label>
            <select
              id="product-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="flex h-10 w-full rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none"
            >
              <option value="">Select a category...</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {selectedCategory && (
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-xs text-[#475569] flex flex-col justify-center">
              <span className="font-semibold text-[#0f2744]">{selectedCategory.name}</span>
              <span className="mt-0.5 tabular-nums">
                {specFields.length} spec field{specFields.length === 1 ? "" : "s"} ·{" "}
                {variantFields.length} variant field{variantFields.length === 1 ? "" : "s"} · Default:{" "}
                {MODE_LABELS[selectedCategory.customizationMode]}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CategoryAttributeDef } from "@/lib/types";
import type { VariantRow } from "./product-form-data";
import {
  MAX_VARIANT_COMBINATIONS,
  parseColorOption,
  cartesianProduct,
  makeSkuPreview,
} from "./product-form-data";

/** Step 4: sizes, colors, stock and price for each variant. */
export function VariantsSection({
  name,
  slug,
  variantFields,
  variants,
  setVariants,
}: {
  name: string;
  slug: string;
  variantFields: CategoryAttributeDef[];
  variants: VariantRow[];
  setVariants: Dispatch<SetStateAction<VariantRow[]>>;
}) {
  const [variantNotice, setVariantNotice] = useState<string | null>(null);

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      { attributes: {}, size: "", color: "", stock: 0, priceOverride: "", sku: "" },
    ]);
  };

  const updateVariantAttr = (index: number, key: string, value: string) => {
    setVariants((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        return { ...row, attributes: { ...row.attributes, [key]: value } };
      })
    );
  };

  const updateVariantField = (
    index: number,
    field: "stock" | "priceOverride" | "sku",
    value: string | number
  ) => {
    setVariants((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeVariantRow = (index: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const handleGenerateCombinations = () => {
    setVariantNotice(null);
    const optionFields = variantFields.filter((f) => f.options && f.options.length > 0);
    if (optionFields.length === 0) {
      const msg = "Add dropdown or color options to this category first to auto-generate combinations.";
      setVariantNotice(msg);
      toast.error(msg);
      return;
    }
    const combos = cartesianProduct(optionFields.map((f) => f.options!));
    if (combos.length > MAX_VARIANT_COMBINATIONS) {
      const msg = `This category creates ${combos.length} combinations, which exceeds the auto-generate limit of ${MAX_VARIANT_COMBINATIONS}. Remove a few option choices in the category template or add only the variant rows you need below.`;
      setVariantNotice(msg);
      toast.error(msg);
      return;
    }

    const used = new Set<string>();
    const generated: VariantRow[] = combos.map((combo, idx) => {
      const attrs: Record<string, string> = {};
      optionFields.forEach((f, i) => {
        attrs[f.key] = combo[i];
      });
      const baseSku = makeSkuPreview(name || slug || "PROD", attrs, idx);
      let sku = baseSku;
      let suffix = 2;
      while (used.has(sku)) {
        sku = `${baseSku}-${suffix}`;
        suffix += 1;
      }
      used.add(sku);
      return {
        attributes: attrs,
        size: attrs.size ?? "",
        color: attrs.color ? parseColorOption(attrs.color).name : "",
        stock: 0,
        priceOverride: "",
        sku,
      };
    });

    setVariants(generated);
    setVariantNotice(`Generated ${generated.length} variant combinations.`);
    toast.success(`Generated ${generated.length} variant combinations`);
  };

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white tabular-nums">
            4
          </span>
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">Variants &amp; Stock</h3>
            <p className="text-xs text-[#64748b]">
              Leave SKU blank to auto-generate a unique one. Optional price override replaces Base Price for that variant.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {variantFields.some((f) => f.options && f.options.length > 0) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleGenerateCombinations}
              className="border-[#bae6fd] bg-[#e0f2fe]/60 text-[#0369a1] hover:bg-[#e0f2fe]"
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Generate combinations
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addVariantRow}
            className="border-[#e2e8f0] bg-white text-[#0f2744]"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add row
          </Button>
        </div>
      </div>

      {variantNotice && (
        <div className="rounded-lg border border-[#bae6fd] bg-[#f0f9ff] px-3.5 py-2.5 text-xs text-[#0c4a6e]">
          {variantNotice}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#e2e8f0]">
        <table className="w-full text-sm">
          <thead className="bg-[#f8fafc] border-b border-[#e2e8f0] text-left text-xs font-semibold text-[#475569]">
            <tr>
              {variantFields.length > 0 ? (
                variantFields.map((vf) => (
                  <th key={vf.key} className="py-2.5 px-3 whitespace-nowrap">
                    {vf.label}
                  </th>
                ))
              ) : (
                <>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">Color</th>
                </>
              )}
              <th className="py-2.5 px-3 min-w-[140px]">SKU (auto if blank)</th>
              <th className="py-2.5 px-3 w-28">Stock</th>
              <th className="py-2.5 px-3 w-36">Price Override (₹)</th>
              <th className="py-2.5 px-2 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {variants.map((row, idx) => (
              <tr key={idx} className="bg-white">
                {variantFields.length > 0 ? (
                  variantFields.map((vf) => (
                    <td key={vf.key} className="p-2 min-w-[120px]">
                      {vf.type === "select" || vf.type === "color" ? (
                        <select
                          value={row.attributes[vf.key] ?? ""}
                          onChange={(e) => updateVariantAttr(idx, vf.key, e.target.value)}
                          className="h-9 w-full rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2 text-xs text-[#0f172a]"
                        >
                          <option value="">Any</option>
                          {(vf.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                              {parseColorOption(opt).name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          value={row.attributes[vf.key] ?? ""}
                          onChange={(e) => updateVariantAttr(idx, vf.key, e.target.value)}
                          placeholder={vf.label}
                          className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs"
                        />
                      )}
                    </td>
                  ))
                ) : (
                  <>
                    <td className="p-2 min-w-[110px]">
                      <Input
                        value={row.attributes.size ?? row.size}
                        onChange={(e) => updateVariantAttr(idx, "size", e.target.value)}
                        placeholder="e.g., M"
                        className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[110px]">
                      <Input
                        value={row.attributes.color ?? row.color}
                        onChange={(e) => updateVariantAttr(idx, "color", e.target.value)}
                        placeholder="e.g., Black"
                        className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs"
                      />
                    </td>
                  </>
                )}

                <td className="p-2">
                  <Input
                    value={row.sku}
                    onChange={(e) => updateVariantField(idx, "sku", e.target.value)}
                    placeholder="Auto-generated"
                    className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs font-mono"
                  />
                </td>

                <td className="p-2">
                  <Input
                    type="number"
                    min="0"
                    value={row.stock}
                    onChange={(e) => updateVariantField(idx, "stock", Number(e.target.value) || 0)}
                    className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs tabular-nums"
                  />
                </td>

                <td className="p-2">
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={row.priceOverride}
                    onChange={(e) => updateVariantField(idx, "priceOverride", e.target.value)}
                    placeholder="Use base"
                    className="h-9 border-[#e2e8f0] bg-[#f8fafc] text-xs tabular-nums"
                  />
                </td>

                <td className="p-2 text-right">
                  <button
                    type="button"
                    onClick={() => removeVariantRow(idx)}
                    disabled={variants.length <= 1}
                    className="rounded p-1.5 text-[#64748b] hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    aria-label={`Remove variant ${idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

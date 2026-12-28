"use client";

import type { Dispatch, SetStateAction } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategoryAttributeDef } from "@/lib/types";
import type { CategoryTemplate, CustomFieldItem } from "./product-form-data";
import { parseColorOption } from "./product-form-data";

/** Step 3: details from the category, plus extra fields for this product only. */
export function SpecificationsSection({
  selectedCategory,
  specFields,
  specValues,
  setSpecValues,
  customFields,
  setCustomFields,
}: {
  selectedCategory: CategoryTemplate | null;
  specFields: CategoryAttributeDef[];
  specValues: Record<string, string | number>;
  setSpecValues: Dispatch<SetStateAction<Record<string, string | number>>>;
  customFields: CustomFieldItem[];
  setCustomFields: Dispatch<SetStateAction<CustomFieldItem[]>>;
}) {
  const addCustomField = () => {
    setCustomFields((prev) => [...prev, { label: "", value: "" }]);
  };

  const updateCustomField = (index: number, field: keyof CustomFieldItem, value: string) => {
    setCustomFields((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeCustomField = (index: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white tabular-nums">
            3
          </span>
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">Specifications</h3>
            <p className="text-xs text-[#64748b]">
              Product details inherited from the selected category, plus any one-off extra fields.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addCustomField}
          className="border-[#e2e8f0] bg-white text-[#0f2744]"
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add extra field
        </Button>
      </div>

      {specFields.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {specFields.map((field) => {
            const current = specValues[field.key] ?? "";
            return (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`spec-${field.key}`} className="text-[#0f2744]">
                  {field.label}
                  {field.unit ? (
                    <span className="ml-1 text-xs font-normal text-[#64748b]">({field.unit})</span>
                  ) : null}
                </Label>
                {field.type === "select" || field.type === "color" ? (
                  <select
                    id={`spec-${field.key}`}
                    value={String(current)}
                    onChange={(e) =>
                      setSpecValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    required={field.required}
                    className="flex h-10 w-full rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none"
                  >
                    <option value="">Select {field.label}...</option>
                    {(field.options ?? []).map((opt) => {
                      const parsed = parseColorOption(opt);
                      return (
                        <option key={opt} value={opt}>
                          {parsed.name}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <Input
                    id={`spec-${field.key}`}
                    type={field.type === "number" ? "number" : "text"}
                    value={String(current)}
                    onChange={(e) =>
                      setSpecValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    required={field.required}
                    placeholder={field.unit ? `e.g., 180 ${field.unit}` : ""}
                    className="border-[#e2e8f0] bg-[#f8fafc]"
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[#64748b]">
          {selectedCategory
            ? "This category has no template spec fields yet. You can still add one-off fields below."
            : "Pick a category in Step 1 to see its specification fields."}
        </p>
      )}

      {/* One-off custom fields */}
      {customFields.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[#e2e8f0]">
          <p className="text-xs font-semibold text-[#475569]">Extra product-only fields</p>
          {customFields.map((cf, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-center">
              <Input
                value={cf.label}
                onChange={(e) => updateCustomField(idx, "label", e.target.value)}
                placeholder="Label (e.g., Wash Care)"
                className="border-[#e2e8f0] bg-[#f8fafc]"
              />
              <Input
                value={cf.value}
                onChange={(e) => updateCustomField(idx, "value", e.target.value)}
                placeholder="Value (e.g., Cold machine wash)"
                className="border-[#e2e8f0] bg-[#f8fafc]"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => removeCustomField(idx)}
                className="h-9 w-9 border-[#e2e8f0] text-[#64748b] hover:text-red-600"
                aria-label="Remove extra field"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategoryAttributeDef, CategoryAttributeType } from "@/lib/types";
import type { CategoryFormData } from "./category-form-data";
import { OptionsChipInput } from "./options-chip-input";

/** The fields that appear when a product is added to this category. */
export function ProductFieldsSection({
  form,
  setForm,
  mode,
  initialData,
}: {
  form: CategoryFormData;
  setForm: Dispatch<SetStateAction<CategoryFormData>>;
  mode: "create" | "edit";
  initialData?: CategoryFormData;
}) {
  const initialAttrKeys = new Set((initialData?.attributes ?? []).map((a) => a.key));
  const removedExistingCount =
    mode === "edit"
      ? (initialData?.attributes ?? []).filter(
          (oldAttr) => !form.attributes.some((curr) => curr.key === oldAttr.key)
        ).length
      : 0;

  const addAttribute = () => {
    const tempKey = `field-${Date.now().toString(36)}`;
    setForm((prev) => ({
      ...prev,
      attributes: [
        ...prev.attributes,
        {
          key: tempKey,
          label: "",
          type: "text",
          role: "spec",
          filterable: false,
          required: false,
          unit: "",
          options: [],
        },
      ],
    }));
  };

  const updateAttribute = (idx: number, patch: Partial<CategoryAttributeDef>) => {
    setForm((prev) => {
      const next = [...prev.attributes];
      const current = next[idx];
      const updated = { ...current, ...patch };
      if (
        patch.label !== undefined &&
        !initialAttrKeys.has(current.key) &&
        current.key.startsWith("field-")
      ) {
        updated.key = current.key; // keep stable until saved; server slugifies fresh labels
      }
      next[idx] = updated;
      return { ...prev, attributes: next };
    });
  };

  const moveAttribute = (idx: number, direction: -1 | 1) => {
    setForm((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.attributes.length) return prev;
      const next = [...prev.attributes];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, attributes: next };
    });
  };

  const removeAttribute = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      attributes: prev.attributes.filter((_, i) => i !== idx),
    }));
  };

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">Product fields template</h3>
          <p className="text-sm text-[#475569]">
            Choose which fields appear when adding products here. Use{" "}
            <strong>Variant</strong> for options that change stock or price (like Size, Color), and{" "}
            <strong>Spec</strong> for info and filters (like GSM, Material).
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addAttribute}
          className="border-[#e2e8f0] shrink-0"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add field
        </Button>
      </div>

      {removedExistingCount > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          You removed {removedExistingCount} existing field(s). Any values already saved on products in this category will be kept safely under each product&apos;s extra fields so nothing is lost.
        </div>
      )}

      {form.attributes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center text-sm text-[#475569]">
          No custom fields yet. Click <strong>Add field</strong> to define attributes like Size, Color, GSM, or Capacity.
        </div>
      ) : (
        <div className="space-y-3">
          {form.attributes.map((attr, idx) => (
            <div
              key={`${attr.key}-${idx}`}
              className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-4"
            >
              <div className="grid gap-3 md:grid-cols-12 items-end">
                <div className="md:col-span-4 space-y-1">
                  <Label className="text-xs text-[#334155]">Field label *</Label>
                  <Input
                    value={attr.label}
                    onChange={(e) => updateAttribute(idx, { label: e.target.value })}
                    placeholder="e.g. Size, GSM, Capacity"
                    className="bg-white border-[#e2e8f0] h-9 text-sm"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <Label className="text-xs text-[#334155]">Input type</Label>
                  <select
                    value={attr.type}
                    onChange={(e) =>
                      updateAttribute(idx, {
                        type: e.target.value as CategoryAttributeType,
                      })
                    }
                    className="w-full h-9 rounded-md border border-[#e2e8f0] bg-white px-2.5 text-sm text-[#0f172a]"
                  >
                    <option value="text">Short text</option>
                    <option value="number">Number</option>
                    <option value="select">Dropdown options</option>
                    <option value="color">Color swatches</option>
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-xs text-[#334155]">Unit (optional)</Label>
                  <Input
                    value={attr.unit ?? ""}
                    onChange={(e) => updateAttribute(idx, { unit: e.target.value })}
                    placeholder="e.g. GSM, ml"
                    className="bg-white border-[#e2e8f0] h-9 text-sm"
                  />
                </div>

                <div className="md:col-span-3 flex items-center justify-end gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => moveAttribute(idx, -1)}
                    disabled={idx === 0}
                    className="h-9 w-9 bg-white border-[#e2e8f0]"
                    aria-label="Move field up"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => moveAttribute(idx, 1)}
                    disabled={idx === form.attributes.length - 1}
                    className="h-9 w-9 bg-white border-[#e2e8f0]"
                    aria-label="Move field down"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removeAttribute(idx)}
                    className="h-9 w-9 bg-white border-[#e2e8f0] text-[#64748b] hover:text-red-600"
                    aria-label={`Remove field ${attr.label || idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {(attr.type === "select" || attr.type === "color") && (
                <div className="space-y-1">
                  <Label className="text-xs text-[#334155]">
                    {attr.type === "color" ? "Color choices" : "Dropdown options"}
                  </Label>
                  <OptionsChipInput
                    options={attr.options ?? []}
                    isColor={attr.type === "color"}
                    onChange={(next) => updateAttribute(idx, { options: next })}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-[#e2e8f0]">
                <div className="inline-flex rounded-md border border-[#e2e8f0] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => updateAttribute(idx, { role: "spec" })}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      attr.role === "spec"
                        ? "bg-[#0f2744] text-white"
                        : "text-[#475569] hover:text-[#0f172a]"
                    }`}
                  >
                    Spec (info)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAttribute(idx, { role: "variant" })}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      attr.role === "variant"
                        ? "bg-[#0369a1] text-white"
                        : "text-[#475569] hover:text-[#0f172a]"
                    }`}
                  >
                    Variant (stock / price)
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attr.filterable}
                    onChange={(e) => updateAttribute(idx, { filterable: e.target.checked })}
                    className="rounded border-[#cbd5e1] accent-[#009fe3]"
                  />
                  Show in storefront filters
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attr.required}
                    onChange={(e) => updateAttribute(idx, { required: e.target.checked })}
                    className="rounded border-[#cbd5e1] accent-[#009fe3]"
                  />
                  Required
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CategoryFormData } from "./category/category-form-data";
import { DEFAULT_FORM } from "./category/category-form-data";
import { BasicDetailsSection } from "./category/basic-details-section";
import { CustomizationSection } from "./category/customization-section";
import { PreviewTemplatesSection } from "./category/preview-templates-section";
import { ProductFieldsSection } from "./category/product-fields-section";

export type { CategoryFormData };

interface CategoryBuilderProps {
  mode: "create" | "edit";
  initialData?: CategoryFormData;
}

export function CategoryBuilder({ mode, initialData }: CategoryBuilderProps) {
  const router = useRouter();
  const [form, setForm] = useState<CategoryFormData>(initialData ?? DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const initialAttrKeys = new Set((initialData?.attributes ?? []).map((a) => a.key));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!form.name.trim()) {
      setErrorMessage("Please enter a category name.");
      return;
    }

    const emptyLabel = form.attributes.find((a) => !a.label.trim());
    if (emptyLabel) {
      setErrorMessage("Every field in the template needs a label.");
      return;
    }

    const missingLabel =
      form.customizationMode === "live_preview" &&
      form.previewTemplates.find((tpl) => !tpl.label.trim());
    if (missingLabel) {
      setErrorMessage(
        "Each Live Preview view needs a label, or remove unused views."
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        customizationMode: form.customizationMode,
        customizationOptional: form.customizationOptional,
        defaultCustomizationPrice: Math.max(0, Number(form.defaultCustomizationPrice) || 0),
        previewTemplates:
          form.customizationMode === "live_preview" ? form.previewTemplates : form.previewTemplates,
        attributes: form.attributes.map((attr) => ({
          ...(initialAttrKeys.has(attr.key) ? { key: attr.key } : {}),
          label: attr.label.trim(),
          type: attr.type,
          role: attr.role,
          filterable: attr.filterable,
          required: attr.required,
          unit: attr.unit?.trim() || undefined,
          options:
            attr.type === "select" || attr.type === "color"
              ? (attr.options ?? []).map((o) => o.trim()).filter(Boolean)
              : undefined,
        })),
        isFeatured: form.isFeatured,
        isActive: form.isActive,
      };

      const endpoint =
        mode === "create"
          ? "/api/v1/admin/categories"
          : `/api/v1/admin/categories/${form._id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        error?: string;
        preservedProducts?: number;
      };

      if (!response.ok) {
        setErrorMessage(data.error || "Could not save category.");
        return;
      }

      if (mode === "edit" && data.preservedProducts && data.preservedProducts > 0) {
        toast.success(
          `Category saved. Preserved removed field values on ${data.preservedProducts} product(s).`
        );
      } else {
        toast.success(mode === "create" ? "Category created" : "Category updated");
      }

      router.push("/v1/admin/categories");
      router.refresh();
    } catch {
      setErrorMessage("Something went wrong while saving. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/v1/admin/categories"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0369a1] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Categories
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            {mode === "create" ? "New Category" : `Edit ${initialData?.name || "Category"}`}
          </h2>
          <p className="text-sm text-[#475569]">
            Set up how products in this category look, customize, and which fields appear when adding them.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            asChild
            className="border-[#e2e8f0] bg-white"
          >
            <Link href="/v1/admin/categories">Cancel</Link>
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0369a1] hover:bg-[#075985] text-white"
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "create" ? "Create Category" : "Save Changes"}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <BasicDetailsSection form={form} setForm={setForm} mode={mode} />

      <CustomizationSection form={form} setForm={setForm} />

      <PreviewTemplatesSection form={form} setForm={setForm} />

      <ProductFieldsSection
        form={form}
        setForm={setForm}
        mode={mode}
        initialData={initialData}
      />

      {/* Bottom Save Bar */}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" asChild className="border-[#e2e8f0] bg-white">
          <Link href="/v1/admin/categories">Cancel</Link>
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="bg-[#0369a1] hover:bg-[#075985] text-white"
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {mode === "create" ? "Create Category" : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}

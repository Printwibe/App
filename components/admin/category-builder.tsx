"use client";

import { useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type {
  CategoryAttributeDef,
  CategoryAttributeType,
  CustomizationMode,
  PreviewTemplate,
} from "@/lib/types";

export interface CategoryFormData {
  _id?: string;
  name: string;
  slug?: string;
  description: string;
  imageUrl: string;
  customizationMode: CustomizationMode;
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  previewTemplates: PreviewTemplate[];
  attributes: CategoryAttributeDef[];
  isFeatured: boolean;
  isActive: boolean;
  productCount?: number;
}

interface CategoryBuilderProps {
  mode: "create" | "edit";
  initialData?: CategoryFormData;
}

const DEFAULT_FORM: CategoryFormData = {
  name: "",
  description: "",
  imageUrl: "",
  customizationMode: "upload_notes",
  customizationOptional: false,
  defaultCustomizationPrice: 0,
  previewTemplates: [],
  attributes: [],
  isFeatured: true,
  isActive: true,
};

function makeLocalId(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `item-${Date.now()}`;
}

async function uploadImageFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/v1/admin/upload", {
    method: "POST",
    body: formData,
  });

  const data = (await response.json()) as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error || "Image upload failed");
  }
  return data.url;
}

function OptionsChipInput({
  options,
  isColor,
  onChange,
}: {
  options: string[];
  isColor: boolean;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const addOption = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (options.some((opt) => opt.toLowerCase() === trimmed.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...options, trimmed]);
    setDraft("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addOption();
    }
  };

  const removeOption = (index: number) => {
    onChange(options.filter((_, i) => i !== index));
  };

  const parseColor = (option: string) => {
    const parts = option.split(":");
    if (parts.length === 2 && /^#[0-9a-fA-F]{3,8}$/.test(parts[1].trim())) {
      return { label: parts[0].trim(), hex: parts[1].trim() };
    }
    return { label: option, hex: null };
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt, idx) => {
          const parsed = isColor ? parseColor(opt) : { label: opt, hex: null };
          return (
            <span
              key={`${opt}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2 py-1 text-xs font-medium text-[#0f172a]"
            >
              {parsed.hex && (
                <span
                  className="h-3 w-3 rounded-full border border-[#cbd5e1] shrink-0"
                  style={{ backgroundColor: parsed.hex }}
                />
              )}
              <span>{parsed.label}</span>
              <button
                type="button"
                onClick={() => removeOption(idx)}
                className="text-[#64748b] hover:text-red-600"
                aria-label={`Remove option ${parsed.label}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isColor
              ? "e.g. Navy:#0F2744 or White (press Enter)"
              : "e.g. Round Neck, Polo (press Enter)"
          }
          className="h-9 text-sm bg-white border-[#e2e8f0]"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addOption}
          className="h-9 shrink-0 border-[#e2e8f0]"
        >
          Add
        </Button>
      </div>
    </div>
  );
}

export function CategoryBuilder({ mode, initialData }: CategoryBuilderProps) {
  const router = useRouter();
  const [form, setForm] = useState<CategoryFormData>(initialData ?? DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingMockupIdx, setUploadingMockupIdx] = useState<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const initialAttrKeys = new Set((initialData?.attributes ?? []).map((a) => a.key));
  const removedExistingCount =
    mode === "edit"
      ? (initialData?.attributes ?? []).filter(
          (oldAttr) => !form.attributes.some((curr) => curr.key === oldAttr.key)
        ).length
      : 0;

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const url = await uploadImageFile(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      toast.success("Cover image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload cover image");
    } finally {
      setUploadingCover(false);
      e.target.value = "";
    }
  };

  const handleMockupUpload = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMockupIdx(idx);
    try {
      const url = await uploadImageFile(file);
      setForm((prev) => {
        const next = [...prev.previewTemplates];
        next[idx] = { ...next[idx], mockupUrl: url };
        return { ...prev, previewTemplates: next };
      });
      toast.success("Mockup image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload mockup image");
    } finally {
      setUploadingMockupIdx(null);
      e.target.value = "";
    }
  };

  const addPreviewTemplate = () => {
    const nextIdx = form.previewTemplates.length + 1;
    const label = nextIdx === 1 ? "Front" : nextIdx === 2 ? "Back" : `View ${nextIdx}`;
    setForm((prev) => ({
      ...prev,
      previewTemplates: [
        ...prev.previewTemplates,
        {
          id: `${makeLocalId(label)}-${Date.now().toString(36).slice(-3)}`,
          label,
          mockupUrl: "",
          printArea: { x: 25, y: 22, width: 50, height: 50 },
        },
      ],
    }));
  };

  const updatePreviewTemplate = (idx: number, patch: Partial<PreviewTemplate>) => {
    setForm((prev) => {
      const next = [...prev.previewTemplates];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, previewTemplates: next };
    });
  };

  const updatePrintArea = (
    idx: number,
    field: keyof PreviewTemplate["printArea"],
    rawValue: number
  ) => {
    const value = Math.max(field === "width" || field === "height" ? 1 : 0, Math.min(100, rawValue));
    setForm((prev) => {
      const next = [...prev.previewTemplates];
      next[idx] = {
        ...next[idx],
        printArea: { ...next[idx].printArea, [field]: value },
      };
      return { ...prev, previewTemplates: next };
    });
  };

  const removePreviewTemplate = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      previewTemplates: prev.previewTemplates.filter((_, i) => i !== idx),
    }));
  };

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

      {/* Section 1: Basic Details */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">Basic details</h3>
          <p className="text-sm text-[#475569]">
            Shoppers see this name, description, and cover image on the homepage and catalog.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="md:col-span-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name" className="text-[#0f172a]">
                Category name *
              </Label>
              <Input
                id="cat-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Phone Cases, Gift Hampers, Notebooks"
                className="border-[#e2e8f0]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc" className="text-[#0f172a]">
                Short description
              </Label>
              <Textarea
                id="cat-desc"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Brief one-line summary for customers browsing this category."
                className="border-[#e2e8f0] min-h-[88px]"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-3 cursor-pointer">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) =>
                    setForm((prev) => ({ ...prev, isActive: checked }))
                  }
                />
                <div>
                  <div className="text-sm font-medium text-[#0f172a]">Active</div>
                  <div className="text-xs text-[#475569]">Visible in the store</div>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <Switch
                  checked={form.isFeatured}
                  onCheckedChange={(checked) =>
                    setForm((prev) => ({ ...prev, isFeatured: checked }))
                  }
                />
                <div>
                  <div className="text-sm font-medium text-[#0f172a]">Show on Homepage</div>
                  <div className="text-xs text-[#475569]">Featured in the category strip</div>
                </div>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[#0f172a]">Cover image</Label>
            <div className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-3 flex flex-col items-center justify-center gap-3 min-h-[196px]">
              {form.imageUrl ? (
                <div className="relative w-full aspect-square max-w-[160px] rounded-md overflow-hidden border border-[#e2e8f0] bg-white">
                  <img
                    src={form.imageUrl}
                    alt={form.name || "Category cover"}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}
                    className="absolute top-1.5 right-1.5 rounded-full bg-white/90 p-1 text-[#0f172a] shadow hover:text-red-600"
                    aria-label="Remove cover image"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="text-center text-[#64748b] space-y-1">
                  <ImagePlus className="h-8 w-8 mx-auto text-[#94a3b8]" />
                  <p className="text-xs font-medium text-[#475569]">1000 × 1000 px (1:1 square)</p>
                  <p className="text-[11px]">PNG, JPG or WEBP (max 5MB)</p>
                </div>
              )}

              <label className="inline-flex items-center gap-2 rounded-md border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-medium text-[#0f2744] hover:bg-[#f1f5f9] cursor-pointer">
                {uploadingCover ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{form.imageUrl ? "Replace image" : "Upload image"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleCoverUpload}
                  className="hidden"
                  disabled={uploadingCover}
                />
              </label>
            </div>
            <Input
              value={form.imageUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
              placeholder="Or paste an image URL (1000 × 1000 px)"
              className="border-[#e2e8f0] text-xs h-8 bg-white"
            />
          </div>
        </div>

        {mode === "edit" && form.slug && (
          <div className="pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0f2744]"
            >
              {showAdvanced ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Advanced link info
            </button>
            {showAdvanced && (
              <div className="mt-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#475569]">
                Web link stays fixed as{" "}
                <code className="font-mono text-[#0f2744]">/products?category={form.slug}</code>{" "}
                even if you rename this category, so shared links never break.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Customization Settings */}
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

      {/* Section 3: Live Preview Template Editor */}
      {form.customizationMode === "live_preview" && (
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">
                Live Preview mockups & printable area
              </h3>
              <p className="text-sm text-[#475569]">
                Upload blank product photos (like Front and Back) and slide the dashed cyan box over the printable area.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addPreviewTemplate}
              className="border-[#e2e8f0] shrink-0"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add view
            </Button>
          </div>

          {form.previewTemplates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center text-sm text-[#475569]">
              No mockup views added yet. Click <strong>Add view</strong> to upload a Front or Back template.
            </div>
          ) : (
            <div className="space-y-5">
              {form.previewTemplates.map((tpl, idx) => (
                <div
                  key={`${tpl.id}-${idx}`}
                  className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 grid gap-5 lg:grid-cols-2"
                >
                  {/* Visual Preview */}
                  <div className="space-y-2">
                    <div className="relative aspect-square max-w-[340px] mx-auto w-full rounded-lg border border-[#cbd5e1] bg-white overflow-hidden">
                      {tpl.mockupUrl ? (
                        <img
                          src={tpl.mockupUrl}
                          alt={tpl.label}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="h-full w-full flex flex-col items-center justify-center text-[#94a3b8] text-xs gap-1.5 p-4 text-center">
                          <ImagePlus className="h-8 w-8" />
                          <span>Upload a blank mockup image to preview</span>
                          <span className="text-[11px] text-[#64748b]">Recommended: 1200 × 1200 px (1:1 square)</span>
                        </div>
                      )}
                      <div
                        className="absolute border-2 border-dashed border-[#009fe3] bg-[#009fe3]/15 pointer-events-none flex items-center justify-center"
                        style={{
                          left: `${tpl.printArea.x}%`,
                          top: `${tpl.printArea.y}%`,
                          width: `${tpl.printArea.width}%`,
                          height: `${tpl.printArea.height}%`,
                        }}
                      >
                        <span className="rounded bg-[#0f2744]/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Print area
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 space-y-1.5">
                        <Label className="text-xs font-medium text-[#0f172a]">View label</Label>
                        <Input
                          value={tpl.label}
                          onChange={(e) =>
                            updatePreviewTemplate(idx, { label: e.target.value })
                          }
                          placeholder="e.g. Front, Back, Wrap"
                          className="bg-white border-[#e2e8f0] h-9"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removePreviewTemplate(idx)}
                        className="mt-6 h-9 w-9 text-[#64748b] hover:text-red-600"
                        aria-label={`Remove view ${tpl.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 rounded-md border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-medium text-[#0f2744] hover:bg-[#f1f5f9] cursor-pointer">
                          {uploadingMockupIdx === idx ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>{tpl.mockupUrl ? "Replace mockup" : "Upload mockup"}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => handleMockupUpload(idx, e)}
                            className="hidden"
                            disabled={uploadingMockupIdx === idx}
                          />
                        </label>
                        <span className="text-[11px] text-[#64748b]">Optional · 1200 × 1200 px (1:1)</span>
                      </div>
                      <Input
                        value={tpl.mockupUrl}
                        onChange={(e) =>
                          updatePreviewTemplate(idx, { mockupUrl: e.target.value })
                        }
                        placeholder="Or paste a mockup URL (1200 × 1200 px, optional)"
                        className="bg-white border-[#e2e8f0] h-8 text-xs"
                      />
                    </div>

                    <div className="space-y-3 pt-1">
                      {(
                        [
                          { key: "x", label: "Left position", min: 0, max: 95 },
                          { key: "y", label: "Top position", min: 0, max: 95 },
                          { key: "width", label: "Box width", min: 5, max: 100 },
                          { key: "height", label: "Box height", min: 5, max: 100 },
                        ] as const
                      ).map((slider) => (
                        <div key={slider.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#334155]">{slider.label}</span>
                            <span className="tabular-nums text-[#0f2744] font-semibold">
                              {Math.round(tpl.printArea[slider.key])}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={slider.min}
                            max={slider.max}
                            value={tpl.printArea[slider.key]}
                            onChange={(e) =>
                              updatePrintArea(idx, slider.key, Number(e.target.value))
                            }
                            className="w-full accent-[#009fe3] cursor-pointer"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 4: Field Template Builder */}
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

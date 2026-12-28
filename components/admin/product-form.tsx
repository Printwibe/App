"use client";

import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type {
  CategoryAttributeDef,
  CustomizationMode,
  Product,
  ProductVariant,
} from "@/lib/types";

interface CategoryTemplate {
  _id: string;
  name: string;
  slug: string;
  customizationMode: CustomizationMode;
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  attributes: CategoryAttributeDef[];
}

interface CustomFieldItem {
  label: string;
  value: string;
}

interface VariantRow {
  attributes: Record<string, string>;
  size: string;
  color: string;
  stock: number;
  priceOverride: string;
  sku: string;
}

interface ProductFormProps {
  product?: Product;
}

const MAX_VARIANT_COMBINATIONS = 200;

const MODE_LABELS: Record<CustomizationMode, string> = {
  live_preview: "Live Preview (mockup canvas)",
  upload_notes: "Upload & Notes",
  none: "Buy Plain (no customization)",
};

function slugifyLocal(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseColorOption(raw: string): { name: string; hex?: string } {
  const idx = raw.indexOf(":");
  if (idx === -1) return { name: raw.trim() };
  return { name: raw.slice(0, idx).trim(), hex: raw.slice(idx + 1).trim() };
}

function cartesianProduct(arrays: string[][]): string[][] {
  return arrays.reduce<string[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])),
    [[]]
  );
}

function makeSkuPreview(productName: string, attrs: Record<string, string>, idx: number): string {
  const seg = (s: string) =>
    parseColorOption(s)
      .name.toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 4) || "VAR";
  const parts = [seg(productName || "PROD")];
  Object.values(attrs)
    .filter(Boolean)
    .slice(0, 3)
    .forEach((v) => parts.push(seg(v)));
  if (parts.length === 1) parts.push(`V${idx + 1}`);
  return parts.join("-");
}

export function ProductForm({ product }: ProductFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categories, setCategories] = useState<CategoryTemplate[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(product?.slug));

  const [categoryId, setCategoryId] = useState<string>(
    product?.categoryId ? String(product.categoryId) : ""
  );
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [basePrice, setBasePrice] = useState(product?.basePrice ? String(product.basePrice) : "");
  const [compareAtPrice, setCompareAtPrice] = useState(
    product?.compareAtPrice ? String(product.compareAtPrice) : ""
  );
  const [customizationPrice, setCustomizationPrice] = useState(
    product?.customizationPrice !== undefined ? String(product.customizationPrice) : "0"
  );
  const [customizationModeOverride, setCustomizationModeOverride] = useState<string>(
    product?.customizationModeOverride ?? "default"
  );
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? false);
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [variantNotice, setVariantNotice] = useState<string | null>(null);
  const [specValues, setSpecValues] = useState<Record<string, string | number>>(
    product?.attributes ?? {}
  );
  const [customFields, setCustomFields] = useState<CustomFieldItem[]>(
    product?.customFields ?? []
  );
  const [variants, setVariants] = useState<VariantRow[]>(() => {
    if (product?.variants && product.variants.length > 0) {
      return product.variants.map((v: ProductVariant) => ({
        attributes: {
          ...(v.attributes ?? {}),
          ...(!v.attributes?.size && v.size ? { size: v.size } : {}),
          ...(!v.attributes?.color && v.color ? { color: v.color } : {}),
        },
        size: v.size ?? "",
        color: v.color ?? "",
        stock: v.stock ?? 0,
        priceOverride: v.priceOverride ? String(v.priceOverride) : "",
        sku: v.sku ?? "",
      }));
    }
    return [{ attributes: {}, size: "", color: "", stock: 0, priceOverride: "", sku: "" }];
  });

  // Load categories
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/v1/admin/categories");
        const data = (await res.json()) as { categories?: CategoryTemplate[] };
        if (!active) return;
        const list = data.categories ?? [];
        setCategories(list);

        if (product) {
          const matchById = product.categoryId
            ? list.find((c) => c._id === String(product.categoryId))
            : undefined;
          const matchBySlug = list.find((c) => c.slug === product.category);
          const chosen = matchById ?? matchBySlug;
          if (chosen) setCategoryId(chosen._id);
        }
      } catch {
        toast.error("Could not load categories");
      } finally {
        if (active) setLoadingCategories(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [product]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c._id === categoryId) ?? null,
    [categories, categoryId]
  );

  const specFields = useMemo(
    () => (selectedCategory?.attributes ?? []).filter((a) => a.role === "spec"),
    [selectedCategory]
  );

  const variantFields = useMemo(
    () => (selectedCategory?.attributes ?? []).filter((a) => a.role === "variant"),
    [selectedCategory]
  );

  const resolvedMode: CustomizationMode = useMemo(() => {
    if (
      customizationModeOverride === "none" ||
      customizationModeOverride === "upload_notes" ||
      customizationModeOverride === "live_preview"
    ) {
      return customizationModeOverride;
    }
    return selectedCategory?.customizationMode ?? "upload_notes";
  }, [customizationModeOverride, selectedCategory]);

  // Name -> auto-slug (unless edited in Advanced)
  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(slugifyLocal(value));
    }
  };

  // Image uploads
  const uploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of fileArray) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          throw new Error(data.error || `Failed to upload ${file.name}`);
        }
        urls.push(data.url);
      }
      setImages((prev) => [...prev, ...urls]);
      toast.success(`Uploaded ${urls.length} image${urls.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const addImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/")) {
      toast.error("Please enter a valid image URL starting with http://, https://, or /");
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setImageUrlInput("");
    toast.success("Image URL added");
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  // Custom fields
  const addCustomField = () => {
    setCustomFields((prev) => [...prev, { label: "", value: "" }]);
  };

  const updateCustomField = (index: number, field: keyof CustomFieldItem, value: string) => {
    setCustomFields((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeCustomField = (index: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== index));
  };

  // Variants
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

  // Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (!categoryId && !product?.category) {
      setErrorBanner("Please pick a category in Step 1 first.");
      return;
    }
    if (!name.trim()) {
      setErrorBanner("Please enter a product name.");
      return;
    }
    const parsedPrice = Number.parseFloat(basePrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorBanner("Please enter a valid base price greater than zero.");
      return;
    }

    const parsedCompare = compareAtPrice.trim() ? Number.parseFloat(compareAtPrice) : null;
    if (parsedCompare !== null && (!Number.isFinite(parsedCompare) || parsedCompare <= 0)) {
      setErrorBanner("Compare-at price must be greater than zero.");
      return;
    }

    const parsedCustPrice = customizationPrice.trim()
      ? Math.max(0, Number.parseFloat(customizationPrice) || 0)
      : 0;

    // Clean spec values matching category numeric types
    const cleanedSpecs: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(specValues)) {
      if (v === "" || v === undefined || v === null) continue;
      const def = specFields.find((f) => f.key === k);
      if (def?.type === "number") {
        const num = Number(v);
        if (Number.isFinite(num)) cleanedSpecs[k] = num;
      } else {
        cleanedSpecs[k] = String(v).trim();
      }
    }

    const payload = {
      name: name.trim(),
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      description: description.trim(),
      ...(categoryId ? { categoryId } : { category: product?.category }),
      basePrice: parsedPrice,
      compareAtPrice: parsedCompare,
      customizationPrice: parsedCustPrice,
      customizationModeOverride:
        customizationModeOverride === "default"
          ? null
          : (customizationModeOverride as CustomizationMode),
      attributes: cleanedSpecs,
      customFields: customFields
        .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
        .filter((f) => f.label.length > 0),
      images,
      variants: variants.map((v) => ({
        attributes: v.attributes,
        size: v.attributes.size ?? v.size ?? "",
        color: v.attributes.color ? parseColorOption(v.attributes.color).name : v.color ?? "",
        stock: Number.isFinite(Number(v.stock)) ? Math.max(0, Math.floor(Number(v.stock))) : 0,
        priceOverride:
          v.priceOverride.trim() && Number.parseFloat(v.priceOverride) > 0
            ? Number.parseFloat(v.priceOverride)
            : null,
        sku: v.sku.trim(),
      })),
      isActive,
      isFeatured,
    };

    setSaving(true);
    try {
      const url = product
        ? `/api/v1/admin/products/${product._id}`
        : "/api/v1/admin/products";
      const method = product ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        const msg = data.error || "Could not save product. Please check your entries.";
        setErrorBanner(msg);
        toast.error(msg);
        return;
      }

      toast.success(product ? "Product updated" : "Product created");
      router.push("/v1/admin/products");
      router.refresh();
    } catch {
      const msg = "Could not save product. Please try again.";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl">
      {errorBanner && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorBanner}
        </div>
      )}

      {/* Step 1 — Pick Category */}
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

      {/* Step 2 — Basic Details */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white tabular-nums">
            2
          </span>
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">Basic Details</h3>
            <p className="text-xs text-[#64748b]">
              Name, photos, description, and pricing (GST-inclusive).
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="product-name" className="text-[#0f2744]">
            Product Name
          </Label>
          <Input
            id="product-name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g., Classic Cotton Round Neck Tee"
            required
            className="border-[#e2e8f0] bg-[#f8fafc]"
          />
        </div>

        {/* Multi-image drag/drop uploader */}
        <div className="space-y-2">
          <Label className="text-[#0f2744]">Product Photos</Label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                uploadFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
              isDragging
                ? "border-[#009fe3] bg-[#e0f2fe]/40"
                : "border-[#cbd5e1] bg-[#f8fafc]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(e) => {
                if (e.target.files?.length) {
                  uploadFiles(e.target.files);
                  e.target.value = "";
                }
              }}
              className="hidden"
            />
            <ImagePlus className="mx-auto h-7 w-7 text-[#64748b]" />
            <p className="mt-2 text-sm text-[#334155]">
              Drag &amp; drop images here, or{" "}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-[#0369a1] hover:underline"
                disabled={uploading}
              >
                browse files
              </button>
            </p>
            <p className="mt-1 text-xs text-[#64748b]">
              Recommended: 1200 × 1200 px (1:1 square) · PNG, JPG, or WEBP up to 5MB each
            </p>
            {uploading && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#0369a1]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Uploading...
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addImageUrl();
                }
              }}
              placeholder="Or paste an image URL (1200 × 1200 px recommended)"
              className="border-[#e2e8f0] bg-white text-xs h-9"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addImageUrl}
              className="h-9 shrink-0 border-[#e2e8f0] bg-white text-[#0f2744]"
            >
              Add URL
            </Button>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-2">
              {images.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="group relative rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] overflow-hidden"
                >
                  <div className="aspect-square">
                    <img
                      src={url}
                      alt={`Product photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {idx === 0 && (
                    <span className="absolute left-1.5 top-1.5 rounded bg-[#0f2744]/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      Cover
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-1 border-t border-[#e2e8f0] bg-white px-1.5 py-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        className="rounded p-1 text-[#475569] hover:bg-[#f1f5f9] disabled:opacity-30"
                        aria-label={`Move photo ${idx + 1} earlier`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        className="rounded p-1 text-[#475569] hover:bg-[#f1f5f9] disabled:opacity-30"
                        aria-label={`Move photo ${idx + 1} later`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="rounded p-1 text-[#64748b] hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove photo ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="product-description" className="text-[#0f2744]">
            Description
          </Label>
          <Textarea
            id="product-description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe fabric, feel, printing quality, and ideal use..."
            className="border-[#e2e8f0] bg-[#f8fafc]"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="product-base-price" className="text-[#0f2744]">
              Base Price (₹)
            </Label>
            <Input
              id="product-base-price"
              type="number"
              min="1"
              step="0.01"
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              placeholder="e.g., 499"
              required
              className="border-[#e2e8f0] bg-[#f8fafc] tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-compare-price" className="text-[#0f2744]">
              Compare-at Price (₹) <span className="text-xs font-normal text-[#64748b]">Optional</span>
            </Label>
            <Input
              id="product-compare-price"
              type="number"
              min="1"
              step="0.01"
              value={compareAtPrice}
              onChange={(e) => setCompareAtPrice(e.target.value)}
              placeholder="e.g., 699"
              className="border-[#e2e8f0] bg-[#f8fafc] tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2.5 text-sm text-[#0f172a] cursor-pointer">
            <Switch checked={isActive} onCheckedChange={setIsActive} />
            <span>Active (visible on store)</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-[#0f172a] cursor-pointer">
            <Switch checked={isFeatured} onCheckedChange={setIsFeatured} />
            <span>Featured on homepage</span>
          </label>
        </div>
      </section>

      {/* Step 3 — Specifications */}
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

      {/* Step 4 — Variants & Stock */}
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

      {/* Step 5 — Customization */}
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

      {/* Collapsed Advanced section for Slug */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-[#0f2744] hover:bg-[#f8fafc]"
        >
          <span>Advanced</span>
          {showAdvanced ? (
            <ChevronDown className="h-4 w-4 text-[#64748b]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#64748b]" />
          )}
        </button>
        {showAdvanced && (
          <div className="border-t border-[#e2e8f0] p-5 space-y-2">
            <Label htmlFor="product-slug" className="text-[#0f2744]">
              URL Slug
            </Label>
            <Input
              id="product-slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"));
              }}
              placeholder="auto-generated-from-name"
              className="border-[#e2e8f0] bg-[#f8fafc] font-mono text-sm"
            />
            <p className="text-xs text-[#64748b]">
              Appears in the product link: <span className="font-mono">/products/{slug || "your-product"}</span>
            </p>
          </div>
        )}
      </section>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/v1/admin/products")}
          disabled={saving}
          className="border-[#e2e8f0] bg-white text-[#0f2744]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="bg-[#0369a1] hover:bg-[#075985] text-white min-w-[140px]"
        >
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : product ? (
            "Save Changes"
          ) : (
            "Create Product"
          )}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type { CustomizationMode, Product, ProductVariant } from "@/lib/types";
import type { CategoryTemplate, CustomFieldItem, VariantRow } from "./product/product-form-data";
import { slugifyLocal, parseColorOption } from "./product/product-form-data";
import { PhotoUploader } from "./product/photo-uploader";
import { CategorySection } from "./product/category-section";
import { SpecificationsSection } from "./product/specifications-section";
import { VariantsSection } from "./product/variants-section";
import { CustomizationSection } from "./product/customization-section";

interface ProductFormProps {
  product?: Product;
}

export function ProductForm({ product }: ProductFormProps) {
  const router = useRouter();

  const [categories, setCategories] = useState<CategoryTemplate[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [saving, setSaving] = useState(false);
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

  // Submit
  const handleSubmit = async (e: FormEvent) => {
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

      <CategorySection
        categories={categories}
        loadingCategories={loadingCategories}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        selectedCategory={selectedCategory}
        specFields={specFields}
        variantFields={variantFields}
      />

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

        <PhotoUploader images={images} setImages={setImages} />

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

      <SpecificationsSection
        selectedCategory={selectedCategory}
        specFields={specFields}
        specValues={specValues}
        setSpecValues={setSpecValues}
        customFields={customFields}
        setCustomFields={setCustomFields}
      />

      <VariantsSection
        name={name}
        slug={slug}
        variantFields={variantFields}
        variants={variants}
        setVariants={setVariants}
      />

      <CustomizationSection
        selectedCategory={selectedCategory}
        resolvedMode={resolvedMode}
        customizationModeOverride={customizationModeOverride}
        setCustomizationModeOverride={setCustomizationModeOverride}
        customizationPrice={customizationPrice}
        setCustomizationPrice={setCustomizationPrice}
      />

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

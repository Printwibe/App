"use client";

import { useState } from "react";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { ChevronDown, ChevronRight, ImagePlus, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type { CategoryFormData } from "./category-form-data";
import { uploadImageFile } from "./category-form-data";

/** Name, description, cover image and visibility. */
export function BasicDetailsSection({
  form,
  setForm,
  mode,
}: {
  form: CategoryFormData;
  setForm: Dispatch<SetStateAction<CategoryFormData>>;
  mode: "create" | "edit";
}) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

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

  return (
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
  );
}

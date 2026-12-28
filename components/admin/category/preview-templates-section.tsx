"use client";

import { useState } from "react";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { ImagePlus, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PreviewTemplate } from "@/lib/types";
import type { CategoryFormData } from "./category-form-data";
import { makeLocalId, uploadImageFile } from "./category-form-data";

/** Live Preview mockup photos and their printable area. */
export function PreviewTemplatesSection({
  form,
  setForm,
}: {
  form: CategoryFormData;
  setForm: Dispatch<SetStateAction<CategoryFormData>>;
}) {
  const [uploadingMockupIdx, setUploadingMockupIdx] = useState<number | null>(null);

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

  if (form.customizationMode !== "live_preview") return null;

  return (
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
  );
}

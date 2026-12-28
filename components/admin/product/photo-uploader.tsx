"use client";

import { useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Product photos: upload, paste a link, reorder and remove. */
export function PhotoUploader({
  images,
  setImages,
}: {
  images: string[];
  setImages: Dispatch<SetStateAction<string[]>>;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");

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

  return (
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
  );
}

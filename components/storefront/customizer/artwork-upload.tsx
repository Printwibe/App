"use client";

import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { formatFileSize, isPdfUpload } from "@/lib/customization";
import type { Customizer } from "./use-customizer";

/** Upload & Notes mode: drop files here (PNG, JPG, JPEG, SVG or PDF). */
export function ArtworkUpload({ customizer }: { customizer: Customizer }) {
  const {
    fileInputRef,
    isDraggingOver,
    setIsDraggingOver,
    isUploading,
    uploadedFiles,
    setUploadedFiles,
    handleFileUpload,
    acceptAttr,
  } = customizer;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFileUpload(file);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDraggingOver
            ? "border-[#009fe3] bg-[#e0f2fe]/40"
            : "border-[#cbd5e1] bg-[#f8fafc]"
        }`}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]">
          {isUploading ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <Upload className="h-6 w-6" />
          )}
        </div>
        <p className="text-sm font-semibold text-[#0f2744]">
          {isUploading ? "Uploading your artwork..." : "Drag & drop your artwork here"}
        </p>
        <p className="mt-1 text-xs text-[#475569]">
          PNG, JPG, JPEG, SVG, or PDF · Max 10 MB
        </p>
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex h-10 items-center justify-center rounded-lg border border-[#009fe3] bg-white px-4 text-sm font-semibold text-[#0369a1] transition-colors hover:bg-[#0369a1] hover:text-white disabled:opacity-50"
        >
          Choose File
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptAttr}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileUpload(file);
          }}
        />
      </div>

      {/* Uploaded files list (image thumbnails + PDF file-icon cards) */}
      {uploadedFiles.length > 0 && (
        <ul className="space-y-2.5">
          {uploadedFiles.map((file, idx) => {
            const isPdf = isPdfUpload(file);
            return (
              <li
                key={`${file.url}-${idx}`}
                className="flex items-center gap-3 rounded-xl border border-[#e2e8f0] bg-white p-3"
              >
                {isPdf ? (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700">
                    <FileText className="h-7 w-7" aria-hidden="true" />
                  </div>
                ) : (
                  <img
                    src={file.url}
                    alt={file.filename}
                    className="h-14 w-14 shrink-0 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] object-contain p-1"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#0f2744]">
                    {file.filename}
                  </p>
                  <p className="tabular-nums text-xs text-[#475569]">
                    {isPdf ? "PDF Document" : "Image"} · {formatFileSize(file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label={`Remove ${file.filename}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] text-[#475569] hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

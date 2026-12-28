"use client";

import { Check, ImageIcon, Move, RotateCcw, Trash2, Upload } from "lucide-react";
import { formatFileSize } from "@/lib/customization";
import type { Customizer } from "./use-customizer";

/** Product photo with the print area, where the artwork is dragged, resized and rotated. */
export function LivePreviewEditor({ customizer }: { customizer: Customizer }) {
  const {
    product,
    fileInputRef,
    printAreaRef,
    previewViews,
    setActiveViewId,
    activeView,
    viewArtworks,
    setViewArtworks,
    activeArtwork,
    activePlacement,
    updateActivePlacement,
    resetActivePlacement,
    handleFileUpload,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    acceptAttr,
  } = customizer;

  return (
    <div className="space-y-4">
      {/* View Tabs (e.g. Front / Back) */}
      {previewViews.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Product views">
          {previewViews.map((view) => {
            const isActive = view.id === activeView.id;
            const hasArt = Boolean(viewArtworks[view.id]);
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveViewId(view.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-[#0f2744] bg-[#0f2744] text-white"
                    : "border-[#e2e8f0] bg-white text-[#0f2744] hover:border-[#009fe3]"
                }`}
              >
                <span>{view.label}</span>
                {hasArt && (
                  <Check
                    className={`h-3.5 w-3.5 ${isActive ? "text-[#38bdf8]" : "text-emerald-600"}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f1f5f9]">
        <div className="relative mx-auto aspect-square w-full max-w-lg select-none">
          {(() => {
            const isPrimaryView = previewViews[0]?.id === activeView.id;
            const resolvedMockupUrl =
              activeView.mockupUrl || (isPrimaryView ? product.images?.[0] : "");
            if (resolvedMockupUrl) {
              return (
                <img
                  src={resolvedMockupUrl}
                  alt={`${product.name} — ${activeView.label} preview`}
                  className="h-full w-full object-contain object-center"
                  draggable={false}
                />
              );
            }
            return (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#f8fafc] px-6 text-center text-[#64748b]">
                <ImageIcon className="h-10 w-10 text-[#94a3b8]" />
                <p className="text-xs font-semibold text-[#475569]">
                  No {activeView.label.toLowerCase()} mockup image available
                </p>
                <p className="text-[11px] text-[#64748b]">
                  You can still upload and position artwork inside the printable area below.
                </p>
              </div>
            );
          })()}

          {/* Percentage Print Area Box */}
          <div
            ref={printAreaRef}
            style={{
              left: `${activeView.printArea.x}%`,
              top: `${activeView.printArea.y}%`,
              width: `${activeView.printArea.width}%`,
              height: `${activeView.printArea.height}%`,
            }}
            className={`absolute overflow-hidden rounded-md border-2 border-dashed transition-colors ${
              activeArtwork ? "border-[#009fe3]/80 bg-[#009fe3]/5" : "border-[#0369a1]/60 bg-white/30"
            }`}
          >
            {activeArtwork ? (
              <div
                role="img"
                aria-label="Draggable artwork preview"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="absolute inset-0 flex cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                style={{
                  transform: `translate(${activePlacement.x}%, ${activePlacement.y}%) scale(${activePlacement.scale}) rotate(${activePlacement.rotation}deg)`,
                  transformOrigin: "center center",
                }}
              >
                <img
                  src={activeArtwork.url}
                  alt={activeArtwork.filename}
                  className="max-h-full max-w-full object-contain pointer-events-none"
                  draggable={false}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2 text-center text-[#0f2744] hover:bg-[#e0f2fe]/40"
              >
                <Upload className="h-5 w-5 text-[#0369a1]" />
                <span className="text-[11px] font-semibold leading-tight">
                  Print area ({activeView.label})
                </span>
                <span className="text-[11px] text-[#475569]">Tap to upload image</span>
              </button>
            )}
          </div>
        </div>

        {activeArtwork && (
          <div className="flex items-center justify-center gap-2 border-t border-[#e2e8f0] bg-white px-4 py-2 text-xs text-[#475569]">
            <Move className="h-3.5 w-3.5 text-[#0369a1]" />
            Drag artwork inside the dashed box to position.
          </div>
        )}
      </div>

      {/* Hidden file input */}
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

      {/* Placement controls (when artwork exists) */}
      {activeArtwork && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0f2744]">
                {activeArtwork.filename}
              </p>
              <p className="tabular-nums text-xs text-[#475569]">
                {formatFileSize(activeArtwork.size)} · Uploaded to secure storage
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={resetActivePlacement}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e8f0] px-2.5 text-xs font-medium text-[#0f2744] hover:bg-[#f1f5f9]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewArtworks((prev) => {
                    const next = { ...prev };
                    delete next[activeView.id];
                    return next;
                  })
                }
                aria-label="Remove artwork"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <div className="flex justify-between">
                <span>Size</span>
                <span className="tabular-nums font-semibold text-[#0f2744]">
                  {Math.round(activePlacement.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2}
                step={0.05}
                value={activePlacement.scale}
                onChange={(e) =>
                  updateActivePlacement({ scale: Number.parseFloat(e.target.value) })
                }
                className="w-full accent-[#009fe3]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <div className="flex justify-between">
                <span>Rotate</span>
                <span className="tabular-nums font-semibold text-[#0f2744]">
                  {activePlacement.rotation}°
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={activePlacement.rotation}
                onChange={(e) =>
                  updateActivePlacement({ rotation: Number.parseInt(e.target.value, 10) })
                }
                className="w-full accent-[#009fe3]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

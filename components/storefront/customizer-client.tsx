"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  FileText,
  ImageIcon,
  Loader2,
  Minus,
  Move,
  Plus,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  formatFileSize,
  getDefaultPrintArea,
  getEffectiveCustomizationFee,
  getEffectiveUnitPrice,
  isPdfUpload,
  validateUploadFile,
} from "@/lib/customization";
import { formatInr, getCustomizationBadge } from "@/lib/storefront";
import type { PreviewTemplate } from "@/lib/types";
import type { StorefrontProduct, StorefrontProductVariant } from "./types";

interface CustomizerClientProps {
  product: StorefrontProduct;
  initialSku?: string;
  editItemIndex?: number | null;
  initialCustomization?: InitialCustomizationData | null;
}

export interface InitialCustomizationData {
  mode?: string;
  buyPlain?: boolean;
  placement?: string;
  notes?: string;
  uploads?: Array<{
    url?: string;
    filename?: string;
    contentType?: string;
    size?: number;
    designId?: string;
  }>;
  viewDesigns?: Record<
    string,
    {
      designId?: string;
      viewId?: string;
      url?: string;
      filename?: string;
      contentType?: string;
      size?: number;
      customPosition?: {
        x?: number;
        y?: number;
        scale?: number;
        rotation?: number;
      };
    }
  >;
}

interface UploadedArtwork {
  url: string;
  filename: string;
  contentType: string;
  size: number;
  designId?: string;
}

interface ViewPlacement {
  x: number; // % offset within print area center (-50..50)
  y: number;
  scale: number; // 0.25..2.0
  rotation: number; // -180..180
}

const DEFAULT_PLACEMENT: ViewPlacement = { x: 0, y: 0, scale: 1, rotation: 0 };
const PLACEMENT_OPTIONS = ["Front", "Back", "Wrap", "Custom"] as const;

export function CustomizerClient({
  product,
  initialSku,
  editItemIndex = null,
  initialCustomization = null,
}: CustomizerClientProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
  } | null>(null);

  const resolvedMode = product.resolvedCustomizationMode;
  const customizationOptional = Boolean(product.categorySummary?.customizationOptional);
  const badge = getCustomizationBadge(resolvedMode);

  // Variant selection (preselect ?sku=... when present)
  const [selectedSku, setSelectedSku] = useState<string>(() => {
    if (initialSku) {
      const match = product.variants.find(
        (v) => v.sku.toLowerCase() === initialSku.toLowerCase()
      );
      if (match) return match.sku;
    }
    const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
    return firstInStock?.sku ?? "";
  });

  const selectedVariant = useMemo<StorefrontProductVariant | null>(() => {
    if (product.variants.length === 0) return null;
    return (
      product.variants.find((v) => v.sku === selectedSku) ??
      product.variants.find((v) => v.stock > 0) ??
      product.variants[0]
    );
  }, [product.variants, selectedSku]);

  // Preview templates for live_preview (graceful fallback to main product image)
  const previewViews = useMemo<PreviewTemplate[]>(() => {
    const fromCat = product.categorySummary?.previewTemplates ?? [];
    if (fromCat.length > 0) return fromCat;
    return [
      {
        id: "front",
        label: "Front",
        mockupUrl: product.images?.[0] || "",
        printArea: getDefaultPrintArea(),
      },
    ];
  }, [product.categorySummary?.previewTemplates, product.images]);

  const [activeViewId, setActiveViewId] = useState<string>(previewViews[0]?.id || "front");
  const activeView = useMemo(
    () => previewViews.find((v) => v.id === activeViewId) ?? previewViews[0],
    [previewViews, activeViewId]
  );

  // Shared state (restored from initialCustomization when editing a cart item)
  const [buyPlain, setBuyPlain] = useState(() => Boolean(initialCustomization?.buyPlain));
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState(() =>
    typeof initialCustomization?.notes === "string" ? initialCustomization.notes : ""
  );
  const [placementLabel, setPlacementLabel] = useState<string>(() => {
    const saved = initialCustomization?.placement;
    return typeof saved === "string" && saved.trim() ? saved : "Front";
  });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Live preview per-view state (artwork + placement)
  const [viewArtworks, setViewArtworks] = useState<Record<string, UploadedArtwork>>(() => {
    const result: Record<string, UploadedArtwork> = {};
    const savedViews = initialCustomization?.viewDesigns;
    if (savedViews && typeof savedViews === "object") {
      for (const [viewId, design] of Object.entries(savedViews)) {
        if (design && typeof design.url === "string" && design.url) {
          result[viewId] = {
            url: design.url,
            filename: design.filename || `${viewId}-artwork`,
            contentType: design.contentType || "image/png",
            size: typeof design.size === "number" ? design.size : 0,
            designId: design.designId,
          };
        }
      }
    }
    return result;
  });
  const [viewPlacements, setViewPlacements] = useState<Record<string, ViewPlacement>>(() => {
    const result: Record<string, ViewPlacement> = {};
    const savedViews = initialCustomization?.viewDesigns;
    if (savedViews && typeof savedViews === "object") {
      for (const [viewId, design] of Object.entries(savedViews)) {
        const pos = design?.customPosition;
        if (pos && typeof pos === "object") {
          result[viewId] = {
            x: typeof pos.x === "number" ? pos.x : DEFAULT_PLACEMENT.x,
            y: typeof pos.y === "number" ? pos.y : DEFAULT_PLACEMENT.y,
            scale: typeof pos.scale === "number" ? pos.scale : DEFAULT_PLACEMENT.scale,
            rotation:
              typeof pos.rotation === "number" ? pos.rotation : DEFAULT_PLACEMENT.rotation,
          };
        }
      }
    }
    return result;
  });

  // Upload & Notes state
  const [uploadedFiles, setUploadedFiles] = useState<UploadedArtwork[]>(() => {
    const savedUploads = initialCustomization?.uploads;
    if (!Array.isArray(savedUploads)) return [];
    return savedUploads
      .filter((u) => u && typeof u.url === "string" && u.url)
      .map((u) => ({
        url: u.url as string,
        filename: u.filename || "artwork",
        contentType: u.contentType || "application/octet-stream",
        size: typeof u.size === "number" ? u.size : 0,
        designId: u.designId,
      }));
  });

  const activeArtwork = viewArtworks[activeView.id] ?? null;
  const activePlacement = viewPlacements[activeView.id] ?? DEFAULT_PLACEMENT;

  const unitPrice = getEffectiveUnitPrice(product.basePrice, selectedVariant);
  const customizationFee = getEffectiveCustomizationFee(
    resolvedMode,
    product.customizationPrice,
    buyPlain
  );
  const totalUnitPrice = unitPrice + customizationFee;
  const totalPrice = totalUnitPrice * quantity;
  const stock = selectedVariant?.stock ?? 0;
  const isOutOfStock = product.variants.length > 0 && stock <= 0;

  const updateActivePlacement = (patch: Partial<ViewPlacement>) => {
    setViewPlacements((prev) => ({
      ...prev,
      [activeView.id]: {
        ...(prev[activeView.id] ?? DEFAULT_PLACEMENT),
        ...patch,
      },
    }));
  };

  const resetActivePlacement = () => {
    setViewPlacements((prev) => ({
      ...prev,
      [activeView.id]: { ...DEFAULT_PLACEMENT },
    }));
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setSubmitError(null);

    const validation = validateUploadFile(
      { name: file.name, type: file.type, size: file.size },
      { mode: resolvedMode }
    );
    if (!validation.ok) {
      setUploadError(validation.error || "Invalid file.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (product._id) formData.append("productId", product._id);
      formData.append(
        "designType",
        resolvedMode === "live_preview" ? activeView.id : placementLabel.toLowerCase()
      );
      formData.append("mode", resolvedMode);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (res.status === 401) {
        const nextUrl = `/products/${product.slug}/customize${
          selectedVariant?.sku ? `?sku=${encodeURIComponent(selectedVariant.sku)}` : ""
        }`;
        router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(data.error || "Upload failed. Please try again.");
        return;
      }

      const asset: UploadedArtwork = {
        url: data.url,
        filename: data.filename || file.name,
        contentType: data.contentType || file.type,
        size: typeof data.size === "number" ? data.size : file.size,
        designId: data.design?.id,
      };

      if (resolvedMode === "live_preview") {
        setViewArtworks((prev) => ({ ...prev, [activeView.id]: asset }));
        setViewPlacements((prev) => ({
          ...prev,
          [activeView.id]: prev[activeView.id] ?? { ...DEFAULT_PLACEMENT },
        }));
      } else {
        setUploadedFiles((prev) => [...prev, asset]);
      }
    } catch {
      setUploadError("Network error during upload. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!printAreaRef.current || !activeArtwork) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = printAreaRef.current.getBoundingClientRect();
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: activePlacement.x,
      originY: activePlacement.y,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dxPct = ((e.clientX - drag.startX) / drag.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / drag.height) * 100;
    const clampedX = Math.max(-50, Math.min(50, drag.originX + dxPct));
    const clampedY = Math.max(-50, Math.min(50, drag.originY + dyPct));
    updateActivePlacement({
      x: Math.round(clampedX * 10) / 10,
      y: Math.round(clampedY * 10) / 10,
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const buildCustomizationData = () => {
    if (resolvedMode === "none" || buyPlain) {
      return {
        mode: resolvedMode,
        buyPlain: true,
        notes: notes.trim() || undefined,
      };
    }

    if (resolvedMode === "live_preview") {
      const viewDesigns: Record<
        string,
        {
          designId?: string;
          viewId: string;
          url: string;
          filename: string;
          contentType: string;
          customPosition: { x: number; y: number; scale: number; rotation: number };
        }
      > = {};
      const uploads: UploadedArtwork[] = [];

      for (const [viewId, art] of Object.entries(viewArtworks)) {
        const pos = viewPlacements[viewId] ?? DEFAULT_PLACEMENT;
        viewDesigns[viewId] = {
          designId: art.designId,
          viewId,
          url: art.url,
          filename: art.filename,
          contentType: art.contentType,
          customPosition: {
            x: pos.x,
            y: pos.y,
            scale: pos.scale,
            rotation: pos.rotation,
          },
        };
        uploads.push(art);
      }

      return {
        mode: "live_preview" as const,
        buyPlain: false,
        viewDesigns,
        uploads,
        designLibrary: uploads.map((u, idx) => ({
          id: u.designId || `upload-${idx}`,
          name: u.filename,
          url: u.url,
          contentType: u.contentType,
          size: u.size,
        })),
        notes: notes.trim() || undefined,
      };
    }

    return {
      mode: "upload_notes" as const,
      buyPlain: false,
      placement: placementLabel,
      uploads: uploadedFiles,
      designLibrary: uploadedFiles.map((u, idx) => ({
        id: u.designId || `upload-${idx}`,
        name: u.filename,
        url: u.url,
        contentType: u.contentType,
        size: u.size,
      })),
      notes: notes.trim() || undefined,
    };
  };

  const handleSubmit = async () => {
    setSubmitError(null);

    if (isOutOfStock) {
      setSubmitError("The selected variant is currently out of stock.");
      return;
    }

    const requiresUpload =
      !buyPlain && (resolvedMode === "live_preview" || resolvedMode === "upload_notes");
    const hasUpload =
      resolvedMode === "live_preview"
        ? Object.keys(viewArtworks).length > 0
        : uploadedFiles.length > 0;

    if (requiresUpload && !hasUpload) {
      setSubmitError(
        customizationOptional
          ? 'Please upload your artwork, or check "Buy plain (no print)" to skip customization.'
          : "Please upload your artwork file before adding to cart."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const customizationData = buildCustomizationData();
      const isCustomized = !buyPlain && resolvedMode !== "none";

      if (editItemIndex !== null && Number.isFinite(editItemIndex)) {
        const res = await fetch("/api/cart/update-customization", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemIndex: editItemIndex,
            customizationData,
          }),
        });
        if (res.status === 401) {
          router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}/customize`)}`);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setSubmitError(data.error || "Failed to update customization.");
          return;
        }
        window.dispatchEvent(new Event("cart-updated"));
        router.push("/cart");
        return;
      }

      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product._id,
          variant: {
            size: selectedVariant?.size || "",
            color: selectedVariant?.color || "",
            sku: selectedVariant?.sku || undefined,
            attributes: selectedVariant?.attributes || undefined,
          },
          quantity,
          isCustomized,
          buyPlain: buyPlain || undefined,
          customizationData,
        }),
      });

      if (res.status === 401) {
        const nextUrl = `/products/${product.slug}/customize${
          selectedVariant?.sku ? `?sku=${encodeURIComponent(selectedVariant.sku)}` : ""
        }`;
        router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data.error || "Failed to add customized item to cart.");
        return;
      }

      window.dispatchEvent(new Event("cart-updated"));
      router.push("/cart");
    } catch {
      setSubmitError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const acceptAttr =
    resolvedMode === "live_preview"
      ? ".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
      : ".png,.jpg,.jpeg,.svg,.pdf,image/png,image/jpeg,image/svg+xml,application/pdf";

  const formatVariantLabel = (v: StorefrontProductVariant) => {
    const attrs = v.attributes ? Object.values(v.attributes).filter(Boolean) : [];
    const base =
      attrs.length > 0
        ? attrs.join(" · ")
        : [v.size, v.color].filter(Boolean).join(" · ") || v.sku || "Standard";
    return v.stock <= 0 ? `${base} (Out of stock)` : base;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/products/${product.slug}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#0f2744] transition-colors hover:bg-[#f1f5f9]"
            aria-label="Back to product"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-[#0f2744] sm:text-xl">{product.name}</h1>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-[#475569]">
              {resolvedMode === "live_preview"
                ? "Upload PNG, JPG, JPEG, or SVG and position it inside the printable area."
                : resolvedMode === "upload_notes"
                  ? "Upload your artwork (PNG, JPG, JPEG, SVG, or PDF) with placement instructions."
                  : "Select your variant and quantity to add to cart."}
            </p>
          </div>
        </div>

        <div className="tabular-nums text-right">
          <div className="text-xs text-[#475569]">Unit price (incl. GST)</div>
          <div className="text-lg font-bold text-[#0369a1]">{formatInr(totalUnitPrice)}</div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Workspace / Upload Area */}
        <section className="space-y-4 lg:col-span-7">
          {/* Optional "Buy plain" toggle */}
          {resolvedMode !== "none" && customizationOptional && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 transition-colors hover:border-[#cbd5e1]">
              <input
                type="checkbox"
                checked={buyPlain}
                onChange={(e) => {
                  setBuyPlain(e.target.checked);
                  setSubmitError(null);
                  setUploadError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#009fe3] focus:ring-[#009fe3]"
              />
              <div>
                <span className="text-sm font-semibold text-[#0f2744]">Buy plain (no print)</span>
                <p className="text-xs text-[#475569]">
                  Skip uploading artwork — customization fee drops to ₹0.
                </p>
              </div>
            </label>
          )}

          {buyPlain || resolvedMode === "none" ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f1f5f9] p-8 text-center">
              {product.images?.[0] ? (
                <img
                  src={product.images[0]}
                  alt={product.name}
                  className="mb-4 max-h-72 w-auto rounded-lg object-contain"
                />
              ) : (
                <ImageIcon className="mb-3 h-12 w-12 text-[#94a3b8]" />
              )}
              <p className="text-sm font-semibold text-[#0f2744]">
                {buyPlain ? "Plain item selected (no print)" : "Standard ready-to-ship item"}
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Customization fee: <span className="tabular-nums font-semibold">₹0</span>
              </p>
            </div>
          ) : resolvedMode === "live_preview" ? (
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
          ) : (
            /* Upload & Notes mode (supports PNG/JPG/JPEG/SVG/PDF) */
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
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </section>

        {/* Right: Controls & Order Summary */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-5">
            {/* Upload button shortcut for live_preview */}
            {resolvedMode === "live_preview" && !buyPlain && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#009fe3] bg-[#f0f9ff] px-4 text-sm font-semibold text-[#0369a1] transition-colors hover:bg-[#0369a1] hover:text-white disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {activeArtwork ? `Replace ${activeView.label} Artwork` : `Upload ${activeView.label} Image`}
                </button>
                <p className="text-[11px] text-[#475569]">
                  Accepted for Live Preview: PNG, JPG, JPEG, SVG (max 10 MB). PDFs are supported on
                  Upload &amp; Notes products.
                </p>
              </div>
            )}

            {/* Variant selector */}
            {product.variants.length > 0 && (
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0f2744]">Variant</span>
                <select
                  value={selectedVariant?.sku || ""}
                  onChange={(e) => setSelectedSku(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
                >
                  {product.variants.map((v) => (
                    <option key={v.sku} value={v.sku} disabled={v.stock <= 0}>
                      {formatVariantLabel(v)} — {formatInr(getEffectiveUnitPrice(product.basePrice, v))}
                    </option>
                  ))}
                </select>
                {selectedVariant?.sku && (
                  <p className="tabular-nums text-[11px] text-[#475569]">
                    SKU: {selectedVariant.sku} · {stock > 0 ? `${stock} in stock` : "Out of stock"}
                  </p>
                )}
              </label>
            )}

            {/* Placement selector (upload_notes mode) */}
            {resolvedMode === "upload_notes" && !buyPlain && (
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0f2744]">Placement</span>
                <select
                  value={placementLabel}
                  onChange={(e) => setPlacementLabel(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
                >
                  {PLACEMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Printing notes */}
            {resolvedMode !== "none" && !buyPlain && (
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0f2744]">
                  Printing instructions <span className="font-normal text-[#64748b]">(optional)</span>
                </span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share text to add, exact placement preferences, or color matching notes..."
                  className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#009fe3] focus:outline-none focus:ring-2 focus:ring-[#009fe3]/20"
                />
              </label>
            )}

            {/* Quantity (hidden when editing existing cart item) */}
            {editItemIndex === null && (
              <div className="flex items-center justify-between border-t border-[#e2e8f0] pt-4">
                <span className="text-sm font-semibold text-[#0f2744]">Quantity</span>
                <div className="inline-flex items-center rounded-lg border border-[#e2e8f0] bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#0f2744] hover:bg-[#f1f5f9] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums min-w-[2.5rem] text-center text-sm font-semibold text-[#0f2744]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => (stock > 0 ? Math.min(stock, q + 1) : q + 1))
                    }
                    disabled={stock > 0 && quantity >= stock}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#0f2744] hover:bg-[#f1f5f9] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Price Summary */}
            <div className="space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
              <div className="flex justify-between text-[#475569]">
                <span>Base / Variant price</span>
                <span className="tabular-nums">{formatInr(unitPrice)}</span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Customization fee</span>
                <span className="tabular-nums">
                  {customizationFee === 0 ? "₹0" : `+${formatInr(customizationFee)}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#e2e8f0] pt-2 text-base font-bold text-[#0f2744]">
                <span>Total (incl. GST)</span>
                <span className="tabular-nums text-[#0369a1]">{formatInr(totalPrice)}</span>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || isUploading || isOutOfStock}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-[#475569]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShoppingCart className="h-4 w-4" />
              )}
              {isOutOfStock
                ? "Out of Stock"
                : editItemIndex !== null
                  ? "Save Customization"
                  : buyPlain || resolvedMode === "none"
                    ? "Add to Cart"
                    : "Add Customized Item to Cart"}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

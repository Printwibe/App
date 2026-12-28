"use client";

import { useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { announceAddedToCart } from "@/lib/consent";
import type { StorefrontProduct, StorefrontProductVariant } from "../types";
import {
  getDefaultPrintArea,
  getEffectiveCustomizationFee,
  getEffectiveUnitPrice,
  validateUploadFile,
} from "@/lib/customization";
import type { PreviewTemplate } from "@/lib/types";
import type {
  InitialCustomizationData,
  UploadedArtwork,
  ViewPlacement,
} from "./customization-data";
import {
  DEFAULT_PLACEMENT,
  restoreViewArtworks,
  restoreViewPlacements,
  restoreUploadedFiles,
  buildCustomizationData,
} from "./customization-data";

export interface CustomizerClientProps {
  product: StorefrontProduct;
  initialSku?: string;
  editItemIndex?: number | null;
  initialCustomization?: InitialCustomizationData | null;
}

/** Everything the design page remembers and does: variant, artwork, position, upload and add to cart. */
export function useCustomizer({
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
  const [viewArtworks, setViewArtworks] = useState<Record<string, UploadedArtwork>>(() =>
    restoreViewArtworks(initialCustomization)
  );
  const [viewPlacements, setViewPlacements] = useState<Record<string, ViewPlacement>>(() =>
    restoreViewPlacements(initialCustomization)
  );

  // Upload & Notes state
  const [uploadedFiles, setUploadedFiles] = useState<UploadedArtwork[]>(() =>
    restoreUploadedFiles(initialCustomization)
  );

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

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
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

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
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
      const customizationData = buildCustomizationData({
        resolvedMode,
        buyPlain,
        notes,
        placementLabel,
        viewArtworks,
        viewPlacements,
        uploadedFiles,
      });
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
      announceAddedToCart(product.slug);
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

  return {
    product,
    editItemIndex,
    fileInputRef,
    printAreaRef,
    resolvedMode,
    customizationOptional,
    setSelectedSku,
    selectedVariant,
    previewViews,
    setActiveViewId,
    activeView,
    buyPlain,
    setBuyPlain,
    quantity,
    setQuantity,
    notes,
    setNotes,
    placementLabel,
    setPlacementLabel,
    isDraggingOver,
    setIsDraggingOver,
    isUploading,
    uploadError,
    setUploadError,
    isSubmitting,
    submitError,
    setSubmitError,
    viewArtworks,
    setViewArtworks,
    uploadedFiles,
    setUploadedFiles,
    activeArtwork,
    activePlacement,
    unitPrice,
    customizationFee,
    totalUnitPrice,
    totalPrice,
    stock,
    isOutOfStock,
    updateActivePlacement,
    resetActivePlacement,
    handleFileUpload,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleSubmit,
    acceptAttr,
  };
}

export type Customizer = ReturnType<typeof useCustomizer>;

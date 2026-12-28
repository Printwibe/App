import type { StorefrontProductVariant } from "../types";
import type { CustomizationMode } from "@/lib/types";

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

export interface UploadedArtwork {
  url: string;
  filename: string;
  contentType: string;
  size: number;
  designId?: string;
}

export interface ViewPlacement {
  x: number; // % offset within print area center (-50..50)
  y: number;
  scale: number; // 0.25..2.0
  rotation: number; // -180..180
}

export const DEFAULT_PLACEMENT: ViewPlacement = { x: 0, y: 0, scale: 1, rotation: 0 };
export function restoreViewArtworks(
  initialCustomization: InitialCustomizationData | null
): Record<string, UploadedArtwork> {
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
}

export function restoreViewPlacements(
  initialCustomization: InitialCustomizationData | null
): Record<string, ViewPlacement> {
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
}

export function restoreUploadedFiles(
  initialCustomization: InitialCustomizationData | null
): UploadedArtwork[] {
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
}

/** The design details that are saved with the cart item. */
export function buildCustomizationData({
  resolvedMode,
  buyPlain,
  notes,
  placementLabel,
  viewArtworks,
  viewPlacements,
  uploadedFiles,
}: {
  resolvedMode: CustomizationMode;
  buyPlain: boolean;
  notes: string;
  placementLabel: string;
  viewArtworks: Record<string, UploadedArtwork>;
  viewPlacements: Record<string, ViewPlacement>;
  uploadedFiles: UploadedArtwork[];
}) {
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
}

export function formatVariantLabel(v: StorefrontProductVariant) {
  const attrs = v.attributes ? Object.values(v.attributes).filter(Boolean) : [];
  const base =
    attrs.length > 0
      ? attrs.join(" · ")
      : [v.size, v.color].filter(Boolean).join(" · ") || v.sku || "Standard";
  return v.stock <= 0 ? `${base} (Out of stock)` : base;
}

import type { CartItem, CustomizationMode, PreviewTemplate } from "@/lib/types";

export type BlobPutFn = (
  pathname: string,
  body: File | Blob | Buffer | ReadableStream,
  options: { access: "public"; contentType?: string }
) => Promise<{ url: string; pathname?: string; contentType?: string }>;

let uploadBlobHandler: BlobPutFn | null = null;
let bulkUploadBlobHandler: BlobPutFn | null = null;

/**
 * Allows integration tests to inject an in-memory `@vercel/blob` mock.
 * Pass `null` to restore the real `put` implementation.
 */
export function setUploadBlobHandler(handler: BlobPutFn | null) {
  uploadBlobHandler = handler;
}

export function getUploadBlobHandler(): BlobPutFn | null {
  return uploadBlobHandler;
}

/**
 * Allows integration tests to inject an in-memory `@vercel/blob` mock for bulk quote uploads.
 * Pass `null` to restore the real `put` implementation.
 */
export function setBulkUploadBlobHandler(handler: BlobPutFn | null) {
  bulkUploadBlobHandler = handler;
}

export function getBulkUploadBlobHandler(): BlobPutFn | null {
  return bulkUploadBlobHandler;
}

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "svg"] as const;
export const ALLOWED_ALL_EXTENSIONS = ["png", "jpg", "jpeg", "svg", "pdf"] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/svg+xml",
] as const;

export const ALLOWED_ALL_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  "application/pdf",
] as const;

const EXTENSION_TO_MIME: Record<string, string[]> = {
  png: ["image/png"],
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  svg: ["image/svg+xml"],
  pdf: ["application/pdf"],
};

export interface UploadValidationResult {
  ok: boolean;
  error?: string;
  extension?: string;
  normalizedMimeType?: string;
}

export function getFileExtension(filename: string): string {
  const clean = filename.trim().toLowerCase();
  const lastDot = clean.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === clean.length - 1) return "";
  return clean.slice(lastDot + 1);
}

export function validateUploadFile(
  file: { name: string; type: string; size: number },
  options?: { mode?: CustomizationMode | string }
): UploadValidationResult {
  const mode = options?.mode;
  const isLivePreview = mode === "live_preview";

  if (!file || !file.name) {
    return { ok: false, error: "No file provided." };
  }

  if (file.size <= 0) {
    return { ok: false, error: "Selected file is empty." };
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      ok: false,
      error: "File too large. Maximum allowed size is 10 MB.",
    };
  }

  const ext = getFileExtension(file.name);
  const mime = (file.type || "").trim().toLowerCase();

  if (ext === "pdf" || mime === "application/pdf") {
    if (isLivePreview) {
      return {
        ok: false,
        error:
          "PDF files are not supported in Live Preview. Please upload a PNG, JPG, JPEG, or SVG image.",
      };
    }
  }

  const allowedExtensions = isLivePreview
    ? (ALLOWED_IMAGE_EXTENSIONS as readonly string[])
    : (ALLOWED_ALL_EXTENSIONS as readonly string[]);
  const allowedMimes = isLivePreview
    ? (ALLOWED_IMAGE_MIME_TYPES as readonly string[])
    : (ALLOWED_ALL_MIME_TYPES as readonly string[]);

  if (!allowedExtensions.includes(ext)) {
    return {
      ok: false,
      error: isLivePreview
        ? "Invalid file type. Only PNG, JPG, JPEG, and SVG images are allowed for Live Preview."
        : "Invalid file type. Only PNG, JPG, JPEG, SVG, and PDF files are allowed.",
    };
  }

  if (!allowedMimes.includes(mime)) {
    return {
      ok: false,
      error: isLivePreview
        ? "Invalid file type. Only PNG, JPG, JPEG, and SVG images are allowed for Live Preview."
        : "Invalid file type. Only PNG, JPG, JPEG, SVG, and PDF files are allowed.",
    };
  }

  const expectedMimesForExt = EXTENSION_TO_MIME[ext] ?? [];
  if (!expectedMimesForExt.includes(mime)) {
    return {
      ok: false,
      error: "File extension does not match its content type.",
    };
  }

  const normalizedMimeType = mime === "image/jpg" ? "image/jpeg" : mime;
  return { ok: true, extension: ext, normalizedMimeType };
}

/**
 * Recursively detects any embedded `data:` base64 URL inside a customization payload.
 */
export function containsDataUrl(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === "string") {
    return value.trimStart().toLowerCase().startsWith("data:");
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsDataUrl(item, depth + 1));
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((v) =>
      containsDataUrl(v, depth + 1)
    );
  }
  return false;
}

export function getEffectiveUnitPrice(
  basePrice: number,
  variant?: { priceOverride?: number | null } | null
): number {
  if (
    variant &&
    typeof variant.priceOverride === "number" &&
    Number.isFinite(variant.priceOverride) &&
    variant.priceOverride > 0
  ) {
    return variant.priceOverride;
  }
  return Number.isFinite(basePrice) ? basePrice : 0;
}

export function getEffectiveCustomizationFee(
  mode: CustomizationMode | string,
  customizationPrice: number,
  buyPlain?: boolean
): number {
  if (mode === "none" || buyPlain === true) return 0;
  return Number.isFinite(customizationPrice) ? Math.max(0, customizationPrice) : 0;
}

/**
 * Decides on the server whether an item is printed, and so whether the fee is
 * due. Artwork always means a printed item, whatever the browser says; an item
 * that is sold plain keeps its notes but never carries artwork to the workshop.
 */
export function resolveItemCustomization(
  mode: CustomizationMode,
  item: Pick<CartItem, "isCustomized" | "buyPlain" | "customizationData">
): Pick<CartItem, "isCustomized" | "buyPlain" | "customizationData"> {
  const data = item.customizationData;
  const hasArtwork = Boolean(
    data?.uploads?.length ||
      data?.designLibrary?.length ||
      Object.keys(data?.viewDesigns ?? {}).length
  );
  const buyPlain = Boolean(item.buyPlain || data?.buyPlain);
  const isCustomized = mode !== "none" && (hasArtwork || (item.isCustomized && !buyPlain));

  if (isCustomized) {
    return { isCustomized, customizationData: data && { ...data, buyPlain: false } };
  }
  return {
    isCustomized,
    buyPlain: buyPlain || undefined,
    customizationData: data && { mode: data.mode, buyPlain: true, notes: data.notes },
  };
}

export function buildBulkQuoteHref(productSlug: string, categorySlug?: string): string {
  const params = new URLSearchParams();
  if (productSlug) params.set("product", productSlug);
  if (categorySlug) params.set("category", categorySlug);
  const qs = params.toString();
  return qs ? `/bulk-quote?${qs}` : "/bulk-quote";
}

export function getDefaultPrintArea(): PreviewTemplate["printArea"] {
  return { x: 25, y: 20, width: 50, height: 55 };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfUpload(file: { contentType?: string; filename?: string; fileType?: string; fileName?: string }): boolean {
  const mime = (file.contentType || file.fileType || "").toLowerCase();
  const name = (file.filename || file.fileName || "").toLowerCase();
  return mime === "application/pdf" || name.endsWith(".pdf");
}

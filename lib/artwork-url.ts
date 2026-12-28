import { del } from "@vercel/blob";
import { shouldUseLocalUploadFallback } from "@/lib/local-upload";
import type { CartItem } from "@/lib/types";

/** Store ID inside a Vercel token: vercel_blob_rw_<storeId>_<secret>. */
function ownBlobHost(): string | undefined {
  const storeId =
    process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3] ||
    process.env.BLOB_STORE_ID?.replace(/^store_/, "");
  return storeId ? `${storeId.toLowerCase()}.public.blob.vercel-storage.com` : undefined;
}

/**
 * True only for a file in our own storage, inside the given folder. The address
 * is parsed first, so tricks such as "https://evil.com/?blob.vercel-storage.com"
 * or "/designs/me/../other/" do not work.
 */
export function isOwnUpload(url: unknown, folder: string): url is string {
  if (typeof url !== "string") return false;
  const prefix = `/${folder}/`;
  try {
    if (url.startsWith("/") && !url.startsWith("//")) {
      const { pathname } = new URL(url, "http://localhost");
      return shouldUseLocalUploadFallback() && pathname.startsWith(`/uploads/local${prefix}`);
    }
    const { protocol, host, username, pathname } = new URL(url);
    return (
      protocol === "https:" && !username && host === ownBlobHost() && pathname.startsWith(prefix)
    );
  } catch {
    return false;
  }
}

export const customerFolder = (userId: unknown) => `designs/${String(userId)}`;

export function getArtworkUrls(data: CartItem["customizationData"]): string[] {
  const urls = [
    ...(data?.uploads ?? []),
    ...(data?.designLibrary ?? []),
    ...Object.values(data?.viewDesigns ?? {}),
  ].flatMap((file) => (file?.url ? [file.url] : []));
  return [...new Set(urls)];
}

/** Customers may only attach files that they uploaded themselves. */
export function hasForeignArtwork(data: CartItem["customizationData"], userId: unknown): boolean {
  return getArtworkUrls(data).some((url) => !isOwnUpload(url, customerFolder(userId)));
}

let blobDeleteHandler: ((url: string) => Promise<void>) | null = null;

/** Lets tests replace the real delete call. Pass `null` to restore it. */
export function setBlobDeleteHandler(handler: ((url: string) => Promise<void>) | null) {
  blobDeleteHandler = handler;
}

export function deleteBlob(url: string): Promise<void> {
  return blobDeleteHandler ? blobDeleteHandler(url) : del(url);
}

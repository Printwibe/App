import { type NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { validateUploadFile } from "@/lib/customization";
import {
  checkRateLimit,
  getIdentifier,
  getRateLimitHeaders,
  rateLimits,
  resetRateLimits,
} from "@/lib/rate-limit";

type BlobPutFn = (
  pathname: string,
  body: File | Blob | Buffer | ReadableStream,
  options: { access: "public"; contentType?: string }
) => Promise<{ url: string; pathname?: string; contentType?: string }>;

let bulkUploadBlobHandler: BlobPutFn | null = null;

/**
 * Allows integration tests to inject an in-memory `@vercel/blob` mock.
 * Pass `null` to restore the real `put` implementation.
 */
export function setBulkUploadBlobHandler(handler: BlobPutFn | null) {
  bulkUploadBlobHandler = handler;
}

/**
 * Allows integration tests to clear bulk-upload rate-limit buckets.
 */
export function resetBulkUploadRateLimit() {
  resetRateLimits("bulk-upload:");
}

export async function POST(request: NextRequest) {
  try {
    const ip = getIdentifier(request);
    const rateLimit = checkRateLimit(`bulk-upload:${ip}`, rateLimits.bulkUpload);
    const rlHeaders = getRateLimitHeaders(rateLimit.remaining, rateLimit.resetTime);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many file uploads. Please wait a few minutes and try again.",
          resetTime: new Date(rateLimit.resetTime).toISOString(),
        },
        { status: 429, headers: rlHeaders }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file provided." },
        { status: 400, headers: rlHeaders }
      );
    }

    const validation = validateUploadFile(
      { name: file.name, type: file.type, size: file.size },
      { mode: "upload_notes" }
    );

    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: rlHeaders }
      );
    }

    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).slice(2, 8);
    const sanitizedFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const blobPath = `bulk-quotes/${timestamp}-${randomSuffix}-${sanitizedFilename}`;

    const putFn: BlobPutFn = bulkUploadBlobHandler ?? put;
    const blob = await putFn(blobPath, file, {
      access: "public",
      contentType: validation.normalizedMimeType || file.type,
    });

    const contentType = validation.normalizedMimeType || file.type;

    return NextResponse.json(
      {
        message: "File uploaded successfully",
        url: blob.url,
        filename: file.name,
        contentType,
        size: file.size,
      },
      { status: 201, headers: rlHeaders }
    );
  } catch (error) {
    console.error("Bulk quote upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload file. Please try again." },
      { status: 500 }
    );
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import {
  getBulkUploadBlobHandler,
  type BlobPutFn,
  validateUploadFile,
} from "@/lib/customization";
import { saveLocalUpload, shouldUseLocalUploadFallback } from "@/lib/local-upload";
import {
  checkRateLimit,
  getIdentifier,
  getRateLimitHeaders,
  rateLimits,
} from "@/lib/rate-limit";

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

    const overridePut = getBulkUploadBlobHandler();
    const blob = overridePut
      ? await overridePut(blobPath, file, {
          access: "public",
          contentType: validation.normalizedMimeType || file.type,
        })
      : shouldUseLocalUploadFallback()
        ? await saveLocalUpload(blobPath, file)
        : await (put as BlobPutFn)(blobPath, file, {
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

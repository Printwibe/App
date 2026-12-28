import { type NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import {
  getBulkUploadBlobHandler,
  type BlobPutFn,
  validateUploadFile,
} from "@/lib/customization";
import { createStorageName, findContentProblem } from "@/lib/file-content";
import { saveLocalUpload, shouldUseLocalUploadFallback } from "@/lib/local-upload";
import {
  checkRateLimit,
  getIdentifier,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const ip = getIdentifier(request);
    const rateLimit = await checkRateLimit("bulkUpload", ip);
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

    const contentProblem = await findContentProblem(
      file,
      validation.normalizedMimeType || file.type
    );
    if (contentProblem) {
      return NextResponse.json(
        { error: contentProblem },
        { status: 400, headers: rlHeaders }
      );
    }

    const blobPath = `bulk-quotes/${createStorageName(file.name)}`;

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

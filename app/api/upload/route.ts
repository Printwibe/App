import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyToken } from "@/lib/auth";
import {
  getUploadBlobHandler,
  type BlobPutFn,
  validateUploadFile,
} from "@/lib/customization";
import { saveLocalUpload, shouldUseLocalUploadFallback } from "@/lib/local-upload";
import { limitRequest } from "@/lib/rate-limit";
import type { CustomDesign } from "@/lib/types";
import { put } from "@vercel/blob";
import { ObjectId } from "mongodb";

function getAuthenticatedUserId(request: NextRequest): ObjectId | null {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded?.userId || !ObjectId.isValid(decoded.userId)) return null;
  return new ObjectId(decoded.userId);
}

export async function POST(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limited = await limitRequest("upload", userId.toHexString());
    if (limited) return limited;

    const formData = await request.formData();
    const file = formData.get("file");
    const productId = (formData.get("productId") as string | null)?.trim() || "";
    const designType = (formData.get("designType") as string | null)?.trim() || "front";
    const orderId = (formData.get("orderId") as string | null)?.trim() || "";
    const mode = (formData.get("mode") as string | null)?.trim() || "";
    const saveToLibrary = formData.get("saveToLibrary") === "true";
    const customPositionStr = formData.get("customPosition") as string | null;

    let customPosition: CustomDesign["customPosition"] | undefined;
    if (customPositionStr) {
      try {
        customPosition = JSON.parse(customPositionStr);
      } catch {
        // Ignore invalid JSON metadata
      }
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const validation = validateUploadFile(
      { name: file.name, type: file.type, size: file.size },
      { mode: mode || undefined }
    );
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const timestamp = Date.now();
    const sanitizedFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const safeDesignType = designType.replace(/[^a-zA-Z0-9_-]/g, "") || "front";

    let blobPath: string;
    if (saveToLibrary) {
      blobPath = `designs/${userId.toHexString()}/library/${safeDesignType}/${timestamp}-${sanitizedFilename}`;
    } else if (orderId) {
      const safeOrderId = orderId.replace(/[^a-zA-Z0-9_-]/g, "");
      blobPath = `designs/${userId.toHexString()}/orders/${safeOrderId}/${safeDesignType}/${timestamp}-${sanitizedFilename}`;
    } else {
      blobPath = `designs/${userId.toHexString()}/${timestamp}-${sanitizedFilename}`;
    }

    const overridePut = getUploadBlobHandler();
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

    const db = await getDatabase();
    const designsCollection = db.collection<CustomDesign>("customDesigns");

    let insertedId: string | undefined;
    if (productId && ObjectId.isValid(productId)) {
      const newDesign: CustomDesign = {
        userId,
        productId: new ObjectId(productId),
        fileName: file.name,
        fileUrl: blob.url,
        fileType: validation.normalizedMimeType || file.type,
        fileSize: file.size,
        dimensions: { width: 500, height: 500 },
        printArea: {
          x: 50,
          y: 50,
          width: 200,
          height: 200,
        },
        customPosition,
        designType: safeDesignType,
        orderId: orderId || undefined,
        savedToLibrary: saveToLibrary,
        status: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await designsCollection.insertOne(newDesign);
      insertedId = result.insertedId.toHexString();
    }

    const contentType = validation.normalizedMimeType || file.type;
    return NextResponse.json({
      message: "Design uploaded successfully",
      url: blob.url,
      filename: file.name,
      contentType,
      size: file.size,
      design: {
        id: insertedId,
        fileUrl: blob.url,
        fileName: file.name,
        contentType,
        size: file.size,
      },
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

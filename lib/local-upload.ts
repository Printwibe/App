import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads", "local");

export function shouldUseLocalUploadFallback(): boolean {
  return process.env.NODE_ENV !== "production" && !process.env.BLOB_READ_WRITE_TOKEN;
}

export async function saveLocalUpload(
  relativePath: string,
  file: File,
): Promise<{ url: string }> {
  const safeSegments = relativePath
    .split(/[/\\]+/)
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, "_"))
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..");

  const resolvedPath = path.resolve(LOCAL_UPLOAD_ROOT, ...safeSegments);
  if (!resolvedPath.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
    throw new Error("Invalid local upload path");
  }

  await mkdir(path.dirname(resolvedPath), { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(resolvedPath, buffer);

  return {
    url: `/uploads/local/${safeSegments.join("/")}`,
  };
}

import crypto from "node:crypto";

const startsWith = (bytes: Buffer, text: string, offset = 0) =>
  bytes.subarray(offset, offset + text.length).equals(Buffer.from(text, "latin1"));

const SIGNATURES: Record<string, (bytes: Buffer) => boolean> = {
  "image/png": (b) => startsWith(b, "\x89PNG"),
  "image/jpeg": (b) => startsWith(b, "\xff\xd8\xff"),
  "image/webp": (b) => startsWith(b, "RIFF") && startsWith(b, "WEBP", 8),
  "application/pdf": (b) => startsWith(b, "%PDF"),
};

/** Anything in an SVG that can run code or load something from another site. */
const ACTIVE_SVG_CONTENT = [
  /<(?:[\w.-]+:)?(?:script|foreignObject|iframe|embed|object|handler|listener)\b/i,
  /[\s"'/]on[a-z]+\s*=\s*["']/i,
  /javascript:/i,
  /<!ENTITY/i,
  /<\?xml-stylesheet/i,
  /attributeName\s*=\s*["']\s*(?:[\w.-]+:)?(?:href|on)/i,
  // Links may only point inside the file or to an embedded photo.
  /(?:href|src)\s*=\s*["'](?!\s*(?:#|data:image\/(?:png|jpe?g|gif|webp)[;,]))/i,
];

/**
 * Checks what a file really contains. The name and type come from the browser
 * and can be anything. Returns an error message, or null when the file is fine.
 */
export async function findContentProblem(file: File, mimeType: string): Promise<string | null> {
  const type = mimeType === "image/jpg" ? "image/jpeg" : mimeType;

  if (type === "image/svg+xml") {
    const svg = await file.text();
    if (!/<(?:[\w.-]+:)?svg[\s>]/i.test(svg)) return "This file is not a valid SVG image.";
    if (ACTIVE_SVG_CONTENT.some((pattern) => pattern.test(svg))) {
      return "This SVG contains scripts or outside links. Please export it as a plain SVG or a PNG.";
    }
    return null;
  }

  const head = Buffer.from(await file.slice(0, 16).arrayBuffer());
  return SIGNATURES[type]?.(head)
    ? null
    : "The file content does not match its type. Please export the file again.";
}

/** A name that nobody can guess, because uploaded files are open to anyone with the link. */
export function createStorageName(filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  return `${crypto.randomUUID()}-${safe}`;
}

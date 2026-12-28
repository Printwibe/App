import type { CategoryAttributeDef, CustomizationMode } from "@/lib/types";

export interface CategoryTemplate {
  _id: string;
  name: string;
  slug: string;
  customizationMode: CustomizationMode;
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  attributes: CategoryAttributeDef[];
}

export interface CustomFieldItem {
  label: string;
  value: string;
}

export interface VariantRow {
  attributes: Record<string, string>;
  size: string;
  color: string;
  stock: number;
  priceOverride: string;
  sku: string;
}

export const MAX_VARIANT_COMBINATIONS = 200;

export const MODE_LABELS: Record<CustomizationMode, string> = {
  live_preview: "Live Preview (mockup canvas)",
  upload_notes: "Upload & Notes",
  none: "Buy Plain (no customization)",
};

export function slugifyLocal(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseColorOption(raw: string): { name: string; hex?: string } {
  const idx = raw.indexOf(":");
  if (idx === -1) return { name: raw.trim() };
  return { name: raw.slice(0, idx).trim(), hex: raw.slice(idx + 1).trim() };
}

export function cartesianProduct(arrays: string[][]): string[][] {
  return arrays.reduce<string[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])),
    [[]]
  );
}

export function makeSkuPreview(productName: string, attrs: Record<string, string>, idx: number): string {
  const seg = (s: string) =>
    parseColorOption(s)
      .name.toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 4) || "VAR";
  const parts = [seg(productName || "PROD")];
  Object.values(attrs)
    .filter(Boolean)
    .slice(0, 3)
    .forEach((v) => parts.push(seg(v)));
  if (parts.length === 1) parts.push(`V${idx + 1}`);
  return parts.join("-");
}

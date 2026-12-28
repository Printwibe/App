import type { CategoryAttributeDef, CustomizationMode, PreviewTemplate } from "@/lib/types";

export interface CategoryFormData {
  _id?: string;
  name: string;
  slug?: string;
  description: string;
  imageUrl: string;
  customizationMode: CustomizationMode;
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  previewTemplates: PreviewTemplate[];
  attributes: CategoryAttributeDef[];
  isFeatured: boolean;
  isActive: boolean;
  productCount?: number;
}

export const DEFAULT_FORM: CategoryFormData = {
  name: "",
  description: "",
  imageUrl: "",
  customizationMode: "upload_notes",
  customizationOptional: false,
  defaultCustomizationPrice: 0,
  previewTemplates: [],
  attributes: [],
  isFeatured: true,
  isActive: true,
};

export function makeLocalId(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `item-${Date.now()}`;
}

export async function uploadImageFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/v1/admin/upload", {
    method: "POST",
    body: formData,
  });

  const data = (await response.json()) as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error || "Image upload failed");
  }
  return data.url;
}

import type { CategoryAttributeDef, CustomizationMode, PreviewTemplate } from "@/lib/types";

export interface StorefrontCategory {
  _id?: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  customizationMode: CustomizationMode;
  customizationOptional?: boolean;
  defaultCustomizationPrice?: number;
  previewTemplates?: PreviewTemplate[];
  attributes: CategoryAttributeDef[];
  sortOrder?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  productCount?: number;
}

export interface StorefrontProductVariant {
  attributes?: Record<string, string>;
  size?: string;
  color?: string;
  priceOverride?: number;
  stock: number;
  sku: string;
}

export interface StorefrontProduct {
  _id?: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  categoryId?: string;
  basePrice: number;
  compareAtPrice?: number;
  customizationPrice: number;
  customizationModeOverride?: CustomizationMode | null;
  resolvedCustomizationMode: CustomizationMode;
  attributes?: Record<string, string | number>;
  customFields?: Array<{ label: string; value: string }>;
  images: string[];
  variants: StorefrontProductVariant[];
  allowCustomization: boolean;
  isFeatured?: boolean;
  isActive: boolean;
  categorySummary?: {
    _id?: string;
    name: string;
    slug: string;
    customizationMode: CustomizationMode;
    customizationOptional?: boolean;
    defaultCustomizationPrice?: number;
    previewTemplates?: PreviewTemplate[];
    attributes: CategoryAttributeDef[];
  } | null;
}

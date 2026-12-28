import { z } from "zod"

// Auth Schemas
export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  phone: z.string().trim().max(20, "Phone number is too long").optional(),
})

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
})

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Invalid email address"),
})

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
})

// Profile Schema. Fields that are left out stay unchanged.
const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+\d\s()-]{0,20}$/, "Please enter a valid phone number")

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
  phone: phoneSchema.nullable().optional(),
  dob: z
    .union([z.literal(""), z.null(), z.coerce.date().min(new Date("1900-01-01")).max(new Date())], {
      error: "Please enter a valid date of birth",
    })
    .optional(),
})

// Address Schema
const addressLine = (message: string) => z.string().trim().min(1, message).max(200)

export const addressSchema = z.object({
  type: z.enum(["home", "work", "other"]).default("home"),
  house: addressLine("House/Flat number is required"),
  street: addressLine("Street is required"),
  city: addressLine("City is required"),
  state: addressLine("State is required"),
  postalCode: z.string().trim().regex(/^\d{6}$/, "Please enter a valid 6-digit PIN code"),
  country: z.string().trim().max(60).default("India"),
  isDefault: z.boolean().default(false),
})

// The only customer fields an admin may change.
export const adminUpdateUserSchema = z.strictObject({
  status: z.enum(["active", "inactive"]).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  phone: phoneSchema.optional(),
})

// Category Schemas
export const customizationModeSchema = z.enum(["none", "upload_notes", "live_preview"])

export const categoryAttributeTypeSchema = z.enum(["text", "number", "select", "color"])

export const categoryAttributeDefSchema = z.object({
  key: z.string().trim().min(1).max(80).optional(),
  label: z.string().trim().min(1, "Field label is required").max(80),
  type: categoryAttributeTypeSchema,
  options: z.array(z.string().trim().min(1)).optional(),
  role: z.enum(["spec", "variant"]),
  filterable: z.boolean().default(false),
  required: z.boolean().default(false),
  unit: z.string().trim().max(24).optional(),
})

export const previewTemplateSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1, "View label is required").max(60),
  mockupUrl: z.string().trim().optional().default(""),
  printArea: z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    width: z.number().min(1).max(100),
    height: z.number().min(1).max(100),
  }),
})

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(120),
  description: z.string().trim().max(500).optional().default(""),
  imageUrl: z.string().trim().optional().default(""),
  customizationMode: customizationModeSchema.default("upload_notes"),
  customizationOptional: z.boolean().default(false),
  defaultCustomizationPrice: z.number().min(0, "Fee cannot be negative").default(0),
  previewTemplates: z.array(previewTemplateSchema).optional().default([]),
  attributes: z.array(categoryAttributeDefSchema).optional().default([]),
  sortOrder: z.number().int().min(0).optional(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

// Note: slug is intentionally excluded so it remains immutable after creation.
export const updateCategorySchema = createCategorySchema.partial()

export const reorderCategoriesSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "At least one category ID is required"),
})

// Product Schemas
export const productVariantSchema = z.object({
  attributes: z.record(z.string(), z.string()).optional(),
  size: z.string().optional().default(""),
  color: z.string().optional().default(""),
  priceOverride: z.number().positive("Price override must be positive").nullable().optional(),
  stock: z.number().int().min(0, "Stock cannot be negative").default(0),
  sku: z.string().trim().optional().default(""),
})

export const productCustomFieldSchema = z.object({
  label: z.string().trim().min(1, "Field label is required").max(80),
  value: z.string().trim().max(300),
})

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(200),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens")
    .optional(),
  description: z.string().optional().default(""),
  categoryId: z.string().trim().optional(),
  category: z.string().trim().optional(),
  basePrice: z.number().positive("Base price must be greater than zero"),
  compareAtPrice: z.number().positive("Compare-at price must be greater than zero").nullable().optional(),
  customizationPrice: z.number().min(0, "Customization price cannot be negative").optional().default(0),
  customizationModeOverride: customizationModeSchema.nullable().optional(),
  attributes: z.record(z.string(), z.union([z.string(), z.number()])).optional().default({}),
  customFields: z.array(productCustomFieldSchema).optional().default([]),
  images: z.array(z.string().trim().min(1)).optional().default([]),
  variants: z.array(productVariantSchema).optional().default([]),
  allowCustomization: z.boolean().optional(),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
})

export const updateProductSchema = createProductSchema.partial()

// Customization data that the browser may save with a cart item. Unknown fields are dropped.
const artworkUrlSchema = z.string().trim().min(1).max(2000)
const shortText = z.string().max(300)

export const customizationDataSchema = z.object({
  mode: customizationModeSchema.optional(),
  buyPlain: z.boolean().optional(),
  placement: z.string().max(100).optional(),
  notes: z.string().max(2000, "Notes can have at most 2000 characters").optional(),
  uploads: z
    .array(
      z.object({
        url: artworkUrlSchema,
        filename: shortText,
        contentType: shortText.optional(),
        size: z.number().min(0).optional(),
        designId: shortText.optional(),
      })
    )
    .max(20)
    .optional(),
  viewDesigns: z
    .record(
      z.string().regex(/^[\w-]{1,60}$/),
      z.object({
        designId: shortText.optional(),
        viewId: shortText.optional(),
        url: artworkUrlSchema.optional(),
        filename: shortText.optional(),
        contentType: shortText.optional(),
        customPosition: z.object({
          x: z.number(),
          y: z.number(),
          width: z.number().optional(),
          height: z.number().optional(),
          scale: z.number().optional(),
          rotation: z.number(),
        }),
      })
    )
    .refine((views) => Object.keys(views).length <= 20, "Too many designs")
    .optional(),
  designLibrary: z
    .array(
      z.object({
        id: shortText,
        name: shortText,
        url: artworkUrlSchema,
        contentType: shortText.optional(),
        size: z.number().min(0).optional(),
      })
    )
    .max(20)
    .optional(),
})

// Cart Schemas
export const MAX_CART_ITEMS = 50
const variantText = z.string().max(100).nullish()

export const addToCartSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid product ID"),
  variant: z
    .object({
      size: variantText,
      color: variantText,
      sku: variantText,
      attributes: z.record(z.string().max(100), z.string().max(200)).nullish(),
    })
    .nullish(),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  isCustomized: z.boolean().nullish(),
  buyPlain: z.boolean().nullish(),
  customizationData: customizationDataSchema.nullish(),
})

export const updateCartSchema = z.object({
  itemIndex: z.number().int().min(0).max(1000),
  quantity: z.number().int().min(0).max(1000, "You can order at most 1000 pieces. Please ask for a bulk quote."),
})

// Order Schemas
export const updateOrderStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]),
})

// Contact Schema
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Invalid email address").max(254),
  phone: z.string().trim().max(20, "Phone number is too long").nullish(),
  subject: z.string().trim().min(2, "Subject must be at least 2 characters").max(200),
  message: z.string().trim().min(5, "Message must be at least 5 characters").max(5000),
})

// Bulk Quote & Inquiry Schemas
export const inquiryStatusSchema = z.enum(["new", "contacted", "quoted", "closed"])

export const createBulkInquirySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone or WhatsApp number")
    .max(20, "Phone number is too long"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .optional()
    .or(z.literal("")),
  companyName: z.string().trim().max(150).optional().or(z.literal("")),
  productId: z.string().trim().optional().or(z.literal("")),
  productName: z.string().trim().max(200).optional().or(z.literal("")),
  categoryName: z.string().trim().max(150).optional().or(z.literal("")),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(1000000, "Please contact us directly for quantities over 1,000,000"),
  neededBy: z.string().trim().max(40).optional().or(z.literal("")),
  designFileUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .or(z.literal("")),
  designFileName: z.string().trim().max(255).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
})

export const updateInquirySchema = z.object({
  type: z.enum(["bulk", "contact"]).default("bulk"),
  status: inquiryStatusSchema.optional(),
  ownerNotes: z.string().max(4000).optional(),
})

// Payment Schema
export const createRazorpayOrderSchema = z.object({
  amount: z.number().positive("Amount must be positive"),
})

// Query Params Schemas
export const paginationSchema = z.object({
  page: z.string().optional().transform(val => parseInt(val || "1", 10)),
  limit: z.string().optional().transform(val => parseInt(val || "20", 10)),
})

export const productFilterSchema = paginationSchema.extend({
  category: z.string().optional(),
  customizable: z.enum(["true", "false"]).optional(),
  customizationMode: customizationModeSchema.optional(),
  featured: z.enum(["true", "false"]).optional(),
  minPrice: z.string().optional(),
  maxPrice: z.string().optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "name_asc"]).optional(),
  search: z.string().optional(),
})

// Type exports
export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type AddressInput = z.infer<typeof addressSchema>
export type CreateProductInput = z.infer<typeof createProductSchema>
export type UpdateProductInput = z.infer<typeof updateProductSchema>
export type AddToCartInput = z.infer<typeof addToCartSchema>
export type UpdateCartInput = z.infer<typeof updateCartSchema>
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>
export type ContactInput = z.infer<typeof contactSchema>
export type CreateRazorpayOrderInput = z.infer<typeof createRazorpayOrderSchema>
export type ProductFilterInput = z.infer<typeof productFilterSchema>

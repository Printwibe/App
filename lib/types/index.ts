import type { ObjectId } from "mongodb";

// User Types
export interface Address {
  type: "home" | "work" | "other";
  house: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface User {
  _id?: ObjectId;
  name: string;
  email: string;
  password: string | null; // Nullable for OAuth users
  phone?: string | null;
  dob?: Date | null;
  role: "user" | "admin";
  status?: "active" | "inactive";
  emailVerified?: boolean; // Set after Google sign-in or a password reset by email
  tokenVersion?: number; // Raised to sign the user out everywhere
  addresses: Address[];
  // OAuth fields
  provider?: "credentials" | "google"; // Authentication provider
  googleId?: string; // Google user ID
  image?: string | null; // Profile picture from OAuth
  createdAt: Date;
  updatedAt: Date;
}

// Admin Type for separate admin authentication
export interface Admin {
  _id?: ObjectId;
  email: string;
  password: string;
  role: "admin";
  name: string;
  status: "active" | "inactive";
  tokenVersion?: number; // Increase to end all existing sessions
  createdAt: Date;
  updatedAt: Date;
}

// Customization & Category Types
export type CustomizationMode = "none" | "upload_notes" | "live_preview";

export type CategoryAttributeType = "text" | "number" | "select" | "color";

export interface CategoryAttributeDef {
  key: string; // auto-slugified from label, immutable-ish once used
  label: string;
  type: CategoryAttributeType;
  options?: string[]; // for "select" / "color" (label or "Name:#hex")
  role: "spec" | "variant";
  filterable: boolean;
  required: boolean;
  unit?: string; // e.g. "GSM", "ml", "oz", "inch"
}

export interface PreviewTemplate {
  id: string; // e.g. "front", "back"
  label: string;
  mockupUrl: string;
  printArea: { x: number; y: number; width: number; height: number }; // percentages 0-100
}

export interface Category {
  _id?: ObjectId;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  customizationMode: CustomizationMode;
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  previewTemplates?: PreviewTemplate[];
  attributes: CategoryAttributeDef[];
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryWithCount extends Category {
  productCount: number;
}

// Product Types
export interface ProductVariant {
  attributes?: Record<string, string>;
  size: string;
  color: string;
  priceOverride?: number;
  stock: number;
  sku: string;
}

export interface Product {
  _id?: ObjectId;
  name: string;
  slug: string;
  description: string;
  categoryId?: ObjectId;
  category: string;
  basePrice: number;
  compareAtPrice?: number;
  customizationPrice: number;
  customizationModeOverride?: CustomizationMode | null;
  attributes?: Record<string, string | number>;
  customFields?: Array<{ label: string; value: string }>;
  images: string[];
  variants: ProductVariant[];
  allowCustomization: boolean;
  isFeatured?: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Custom Design Types
export interface CustomDesign {
  _id?: ObjectId;
  userId: ObjectId;
  productId: ObjectId;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  dimensions: {
    width: number;
    height: number;
  };
  printArea: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  customPosition?: {
    x: number; // percentage from left
    y: number; // percentage from top
    width: number; // percentage of container
    height: number; // percentage of container
    rotation?: number; // degrees
  };
  designType?: string; // front, back, wraparound, preview
  orderId?: string; // Order/saved design identifier
  savedToLibrary?: boolean; // If saved to user's library
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  updatedAt: Date;
}

// Cart Types
export interface CartUploadAsset {
  url: string;
  filename: string;
  contentType?: string;
  size?: number;
  designId?: string;
}

export interface CartItem {
  productId: ObjectId;
  name: string;
  slug: string;
  image: string;
  variant: {
    size: string;
    color: string;
    sku?: string;
    attributes?: Record<string, string>;
  };
  quantity: number;
  isCustomized: boolean;
  buyPlain?: boolean;
  customDesigns?: {
    frontDesignId?: string;
    backDesignId?: string;
    wraparoundDesignId?: string;
    previewDesignId?: string;
    notes?: string;
  };
  // Temporary local designs (before order confirmation)
  tempDesigns?: {
    front?: {
      preview: string; // Base64 preview
      customPosition?: {
        x: number;
        y: number;
        width: number;
        height: number;
        rotation?: number;
      };
      fileName?: string;
      fileType?: string;
      isUrl?: boolean; // If design is from URL
    };
    back?: {
      preview: string;
      customPosition?: {
        x: number;
        y: number;
        width: number;
        height: number;
        rotation?: number;
      };
      fileName?: string;
      fileType?: string;
      isUrl?: boolean;
    };
    wraparound?: {
      preview: string;
      customPosition?: {
        x: number;
        y: number;
        width: number;
        height: number;
        rotation?: number;
      };
      fileName?: string;
      fileType?: string;
      isUrl?: boolean;
    };
    preview?: {
      preview: string;
      customPosition?: {
        x: number;
        y: number;
        width: number;
        height: number;
        rotation?: number;
      };
      fileName?: string;
      fileType?: string;
      isUrl?: boolean;
    };
    notes?: string;
  };
  // New customization data from workspace
  customizationData?: {
    mode?: CustomizationMode;
    buyPlain?: boolean;
    placement?: string;
    uploads?: CartUploadAsset[];
    viewDesigns?: Record<
      string,
      {
        designId?: string;
        viewId?: string;
        url?: string;
        filename?: string;
        contentType?: string;
        customPosition: {
          x: number;
          y: number;
          width?: number;
          height?: number;
          scale?: number;
          rotation: number;
        };
      }
    >;
    designLibrary?: Array<{
      id: string;
      name: string;
      url: string;
      contentType?: string;
      size?: number;
    }>;
    notes?: string;
  };
  // Legacy support
  customDesignId?: ObjectId;
  unitPrice: number;
  customizationFee: number;
}

export interface Cart {
  _id?: ObjectId;
  userId: ObjectId;
  items: CartItem[];
  updatedAt: Date;
}

// Order Types
export interface OrderItem {
  productId: ObjectId;
  name: string;
  variant: {
    size: string;
    color: string;
    sku?: string;
    attributes?: Record<string, string>;
  };
  quantity: number;
  isCustomized: boolean;
  customDesigns?: {
    front?: {
      designId: string;
      fileUrl: string;
      fileName: string;
    };
    back?: {
      designId: string;
      fileUrl: string;
      fileName: string;
    };
    wraparound?: {
      designId: string;
      fileUrl: string;
      fileName: string;
    };
    preview?: {
      designId: string;
      fileUrl: string;
      fileName: string;
    };
    notes?: string;
  };
  // Legacy support
  customDesign?: {
    designId: ObjectId;
    fileUrl: string;
    fileName: string;
    printArea: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  };
  unitPrice: number;
  customizationFee: number;
  itemTotal: number;
}

export interface Order {
  _id?: ObjectId;
  orderId: string;
  userId: ObjectId;
  items: OrderItem[];
  shippingAddress: Address;
  paymentMethod: "razorpay" | "cod" | "manual_upi" | "manual_qr";
  paymentStatus: "pending" | "paid" | "failed";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  manualPaymentDetails?: {
    transactionId?: string;
    screenshotUrl?: string;
    method?: "upi" | "qr";
  };
  orderStatus:
    | "pending"
    | "confirmed"
    | "processing"
    | "shipped"
    | "delivered"
    | "cancelled";
  stockReserved?: boolean; // False once the stock was given back
  attention?: string; // Problem an admin must solve, such as "paid but sold out"
  tracking?: {
    courierName?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    updatedAt?: Date;
  };
  subtotal: number;
  shipping: number;
  tax?: number;
  discount: number;
  promoCode?: string;
  total: number;
  createdAt: Date;
  updatedAt: Date;
}

// Promo Code Types
export interface PromoCode {
  _id?: ObjectId;
  code: string;
  description: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  validFrom: Date;
  validUntil: Date;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Legal Page Types
export type LegalPageType = "terms" | "privacy" | "shipping" | "returns";

export interface LegalPage {
  _id?: ObjectId;
  type: LegalPageType;
  title: string;
  content: string;
  version: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Bulk Quote / Inquiry Types
export type InquiryStatus = "new" | "contacted" | "quoted" | "closed";

export interface BulkInquiry {
  _id?: ObjectId;
  name: string;
  phone: string;
  email?: string;
  companyName?: string;
  productId?: ObjectId;
  productName?: string;
  categoryName?: string;
  quantity: number;
  neededBy?: string;
  designFileUrl?: string;
  designFileName?: string;
  notes?: string;
  status: InquiryStatus;
  ownerNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ContactInquiry {
  _id?: ObjectId;
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
  status: InquiryStatus | "read" | "replied";
  ownerNotes?: string;
  createdAt: Date;
  updatedAt?: Date;
}

// Store settings, edited in the admin panel
export interface StoreSettings {
  _id?: string;
  storeName: string;
  logoUrl?: string;
  adminEmail: string;
  supportEmail: string;
  phone?: string;
  whatsappNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  country: string;
  postalCode?: string;
  businessHours?: string;
  aboutUs?: string;
  shippingCost: number;
  freeShippingThreshold?: number;
  lowStockThreshold?: number;
  taxRate?: number;
  currency: string;
  announcementBar?: {
    enabled: boolean;
    text: string;
  };
  hero?: {
    headline: string;
    subcopy: string;
    primaryCta: string;
    secondaryCta: string;
    imageUrl?: string;
  };
  faqs?: Array<{
    question: string;
    answer: string;
  }>;
  socialMedia?: {
    facebook?: string;
    twitter?: string;
    instagram?: string;
    linkedin?: string;
  };
  updatedAt?: Date;
  createdAt?: Date;
}

import type { CustomizationMode } from "@/lib/types";

export interface AnnouncementBarSettings {
  enabled: boolean;
  text: string;
}

export interface HeroSettings {
  headline: string;
  subcopy: string;
  primaryCta: string;
  secondaryCta: string;
  imageUrl?: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface PublicStoreSettings {
  storeName: string;
  logoUrl?: string;
  supportEmail: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  businessHours: string;
  aboutUs: string;
  currency: string;
  shippingCost: number;
  freeShippingThreshold?: number;
  announcementBar: AnnouncementBarSettings;
  hero: HeroSettings;
  faqs: FaqItem[];
  paymentMethods: {
    razorpay?: {
      enabled: boolean;
      name: string;
      description: string;
    };
    cod?: {
      enabled: boolean;
      name: string;
      description: string;
    };
  };
  socialMedia: {
    facebook?: string;
    twitter?: string;
    instagram?: string;
    linkedin?: string;
  };
  policies: {
    termsOfService?: string;
    privacyPolicy?: string;
    returnPolicy?: string;
  };
}

export const DEFAULT_ANNOUNCEMENT_BAR: AnnouncementBarSettings = {
  enabled: true,
  text: "All-India Shipping · Razorpay & COD Available · Single & Bulk Orders",
};

export const DEFAULT_HERO: HeroSettings = {
  headline: "Custom Printing & Personalized Gifts for You and Your Team",
  subcopy:
    "Order personalized single items online or request fast bulk quotes for corporate teams, events, and small businesses across India.",
  primaryCta: "Shop Products",
  secondaryCta: "Request Bulk Quote",
  imageUrl: "",
};

export const DEFAULT_FAQS: FaqItem[] = [
  {
    question: "What file formats do you accept for custom prints?",
    answer:
      "We accept PNG, JPG, JPEG, SVG, and PDF files. For products with Live Preview, upload PNG, JPG, JPEG, or SVG for instant placement on the mockup. For Upload & Notes products and bulk quotes, PDF files are also supported.",
  },
  {
    question: "What resolution (DPI) should my artwork have?",
    answer:
      "For crisp, vibrant print results, we recommend high-resolution artwork at 300 DPI at the intended print size. Transparent-background PNG or vector SVG files work best for apparel and logos.",
  },
  {
    question: "How long does printing and all-India dispatch take?",
    answer:
      "Standard custom single orders are printed and dispatched across India after order confirmation. Delivery timelines vary by PIN code and courier serviceability. For bulk or event orders with a specific deadline, share your preferred date on the Bulk Quote form.",
  },
  {
    question: "Can I return or exchange a custom-printed item?",
    answer:
      "Because personalized products are made to order with your artwork, returns are only accepted for damaged, defective, or incorrectly printed items. Please share unboxing photos with support if an order arrives damaged.",
  },
  {
    question: "Do listed prices include GST?",
    answer:
      "Yes. All INR prices displayed on PrintWibe are GST-inclusive. Shipping and any promo code discounts are clearly shown before you place your order.",
  },
];

export const DEFAULT_PAYMENT_METHODS: PublicStoreSettings["paymentMethods"] = {
  razorpay: {
    enabled: true,
    name: "Pay Online",
    description: "UPI, Credit/Debit Card, Net Banking & Wallets",
  },
  cod: {
    enabled: true,
    name: "Cash on Delivery",
    description: "Pay with cash when your order is delivered",
  },
};

export function mergePublicSettings(
  raw?: Partial<PublicStoreSettings> | Record<string, unknown> | null
): PublicStoreSettings {
  const doc = (raw ?? {}) as Partial<PublicStoreSettings>;

  const announcementBar: AnnouncementBarSettings = {
    enabled:
      typeof doc.announcementBar?.enabled === "boolean"
        ? doc.announcementBar.enabled
        : DEFAULT_ANNOUNCEMENT_BAR.enabled,
    text:
      typeof doc.announcementBar?.text === "string" && doc.announcementBar.text.trim().length > 0
        ? doc.announcementBar.text
        : DEFAULT_ANNOUNCEMENT_BAR.text,
  };

  const hero: HeroSettings = {
    headline:
      typeof doc.hero?.headline === "string" && doc.hero.headline.trim().length > 0
        ? doc.hero.headline
        : DEFAULT_HERO.headline,
    subcopy:
      typeof doc.hero?.subcopy === "string" && doc.hero.subcopy.trim().length > 0
        ? doc.hero.subcopy
        : DEFAULT_HERO.subcopy,
    primaryCta:
      typeof doc.hero?.primaryCta === "string" && doc.hero.primaryCta.trim().length > 0
        ? doc.hero.primaryCta
        : DEFAULT_HERO.primaryCta,
    secondaryCta:
      typeof doc.hero?.secondaryCta === "string" && doc.hero.secondaryCta.trim().length > 0
        ? doc.hero.secondaryCta
        : DEFAULT_HERO.secondaryCta,
    imageUrl: typeof doc.hero?.imageUrl === "string" ? doc.hero.imageUrl : "",
  };

  const faqs: FaqItem[] =
    Array.isArray(doc.faqs) && doc.faqs.length > 0
      ? doc.faqs.filter(
          (item): item is FaqItem =>
            Boolean(item) &&
            typeof item.question === "string" &&
            item.question.trim().length > 0 &&
            typeof item.answer === "string" &&
            item.answer.trim().length > 0
        )
      : DEFAULT_FAQS;

  return {
    storeName:
      typeof doc.storeName === "string" && doc.storeName.trim().length > 0
        ? doc.storeName
        : "PrintWibe",
    logoUrl: typeof doc.logoUrl === "string" ? doc.logoUrl : "",
    supportEmail: typeof doc.supportEmail === "string" ? doc.supportEmail : "",
    phone: typeof doc.phone === "string" ? doc.phone : "",
    whatsappNumber: typeof doc.whatsappNumber === "string" ? doc.whatsappNumber.trim() : "",
    address: typeof doc.address === "string" ? doc.address : "",
    city: typeof doc.city === "string" ? doc.city : "",
    state: typeof doc.state === "string" ? doc.state : "",
    country:
      typeof doc.country === "string" && doc.country.trim().length > 0
        ? doc.country
        : "India",
    postalCode: typeof doc.postalCode === "string" ? doc.postalCode : "",
    businessHours: typeof doc.businessHours === "string" ? doc.businessHours : "",
    aboutUs: typeof doc.aboutUs === "string" ? doc.aboutUs : "",
    currency:
      typeof doc.currency === "string" && doc.currency.trim().length > 0
        ? doc.currency
        : "INR",
    shippingCost: typeof doc.shippingCost === "number" ? doc.shippingCost : 0,
    freeShippingThreshold:
      typeof doc.freeShippingThreshold === "number" ? doc.freeShippingThreshold : undefined,
    announcementBar,
    hero,
    faqs: faqs.length > 0 ? faqs : DEFAULT_FAQS,
    paymentMethods: doc.paymentMethods || DEFAULT_PAYMENT_METHODS,
    socialMedia: doc.socialMedia || {},
    policies: doc.policies || {},
  };
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(safe);
}

export function getCustomizationBadge(mode: CustomizationMode | string): {
  label: string;
  className: string;
} {
  if (mode === "live_preview") {
    return {
      label: "Live Preview",
      className: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
    };
  }
  if (mode === "upload_notes") {
    return {
      label: "Upload & Notes",
      className: "bg-[#f1f5f9] text-[#0f2744] border-[#cbd5e1]",
    };
  }
  return {
    label: "Ready to Ship",
    className: "bg-[#f8fafc] text-[#475569] border-[#e2e8f0]",
  };
}

export function buildWhatsAppHref(whatsappNumber?: string, message?: string): string | null {
  if (!whatsappNumber) return null;
  const digits = whatsappNumber.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const base = `https://wa.me/${digits}`;
  if (message && message.trim().length > 0) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

export function extractShippingConfig(payload: unknown): {
  shippingCost: number;
  freeShippingThreshold?: number;
} {
  const root = (payload ?? {}) as Record<string, unknown>;
  const settings =
    root.settings && typeof root.settings === "object"
      ? (root.settings as Record<string, unknown>)
      : root;
  const rawCost = Number(settings.shippingCost);
  const shippingCost =
    settings.shippingCost !== undefined &&
    settings.shippingCost !== null &&
    Number.isFinite(rawCost)
      ? Math.max(0, rawCost)
      : 0;
  const rawThreshold = Number(settings.freeShippingThreshold);
  const freeShippingThreshold =
    settings.freeShippingThreshold !== undefined &&
    settings.freeShippingThreshold !== null &&
    Number.isFinite(rawThreshold)
      ? rawThreshold
      : undefined;
  return { shippingCost, freeShippingThreshold };
}

export function parseColorOption(raw: string): { name: string; hex?: string } {
  const idx = raw.indexOf(":");
  if (idx === -1) return { name: raw.trim() };
  const name = raw.slice(0, idx).trim();
  const hex = raw.slice(idx + 1).trim();
  return { name, hex: hex.startsWith("#") ? hex : undefined };
}

import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import {
  DEFAULT_ANNOUNCEMENT_BAR,
  DEFAULT_HERO,
  DEFAULT_FAQS,
} from "@/lib/storefront";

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

function getAuthenticatedAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

/**
 * GET /api/v1/admin/settings
 * Get store settings (admin only)
 */
export async function GET(request: NextRequest) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const settingsCollection = db.collection<StoreSettings>("settings");

    let settings = await settingsCollection.findOne({});

    if (!settings) {
      const defaultSettings: StoreSettings = {
        storeName: "PrintWibe",
        logoUrl: "",
        adminEmail: "",
        supportEmail: "",
        phone: "",
        whatsappNumber: "",
        address: "",
        city: "",
        state: "",
        country: "India",
        postalCode: "",
        businessHours: "",
        aboutUs: "",
        shippingCost: 0,
        freeShippingThreshold: undefined,
        lowStockThreshold: 5,
        currency: "INR",
        announcementBar: DEFAULT_ANNOUNCEMENT_BAR,
        hero: DEFAULT_HERO,
        faqs: DEFAULT_FAQS,
        socialMedia: {
          facebook: "",
          twitter: "",
          instagram: "",
          linkedin: "",
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await settingsCollection.insertOne(defaultSettings);
      settings = await settingsCollection.findOne({});
    }

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Settings fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * PUT /api/v1/admin/settings
 * Update store settings (admin only) - supports partial updates
 */
export async function PUT(request: NextRequest) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const db = await getDatabase();
    const settingsCollection = db.collection<StoreSettings>("settings");
    const existingSettings = await settingsCollection.findOne({});

    const updateData: Partial<StoreSettings> = {
      updatedAt: new Date(),
    };

    const stringFields: Array<
      | "storeName"
      | "logoUrl"
      | "adminEmail"
      | "supportEmail"
      | "phone"
      | "whatsappNumber"
      | "address"
      | "city"
      | "state"
      | "country"
      | "postalCode"
      | "businessHours"
      | "aboutUs"
      | "currency"
    > = [
      "storeName",
      "logoUrl",
      "adminEmail",
      "supportEmail",
      "phone",
      "whatsappNumber",
      "address",
      "city",
      "state",
      "country",
      "postalCode",
      "businessHours",
      "aboutUs",
      "currency",
    ];

    for (const field of stringFields) {
      if (field in body && body[field] !== undefined) {
        updateData[field] = typeof body[field] === "string" ? body[field].trim() : "";
      }
    }

    if ("shippingCost" in body && body.shippingCost !== undefined) {
      const n = Number(body.shippingCost);
      if (Number.isFinite(n) && n >= 0) updateData.shippingCost = n;
    }

    if ("freeShippingThreshold" in body) {
      if (body.freeShippingThreshold === null || body.freeShippingThreshold === "") {
        updateData.freeShippingThreshold = undefined;
      } else {
        const n = Number(body.freeShippingThreshold);
        if (Number.isFinite(n) && n >= 0) updateData.freeShippingThreshold = n;
      }
    }

    if ("lowStockThreshold" in body && body.lowStockThreshold !== undefined) {
      const n = Number(body.lowStockThreshold);
      if (Number.isFinite(n) && n >= 0) updateData.lowStockThreshold = Math.floor(n);
    }

    if ("taxRate" in body && body.taxRate !== undefined) {
      const n = Number(body.taxRate);
      if (Number.isFinite(n) && n >= 0) updateData.taxRate = n;
    }

    if (body.announcementBar && typeof body.announcementBar === "object") {
      updateData.announcementBar = {
        enabled: Boolean(body.announcementBar.enabled),
        text:
          typeof body.announcementBar.text === "string"
            ? body.announcementBar.text.trim()
            : "",
      };
    }

    if (body.hero && typeof body.hero === "object") {
      updateData.hero = {
        headline:
          typeof body.hero.headline === "string" ? body.hero.headline.trim() : "",
        subcopy:
          typeof body.hero.subcopy === "string" ? body.hero.subcopy.trim() : "",
        primaryCta:
          typeof body.hero.primaryCta === "string"
            ? body.hero.primaryCta.trim()
            : "",
        secondaryCta:
          typeof body.hero.secondaryCta === "string"
            ? body.hero.secondaryCta.trim()
            : "",
        imageUrl:
          typeof body.hero.imageUrl === "string" ? body.hero.imageUrl.trim() : "",
      };
    }

    if (Array.isArray(body.faqs)) {
      updateData.faqs = body.faqs
        .filter(
          (item: unknown): item is { question: string; answer: string } =>
            Boolean(item) &&
            typeof (item as { question?: unknown }).question === "string" &&
            typeof (item as { answer?: unknown }).answer === "string" &&
            (item as { question: string }).question.trim().length > 0 &&
            (item as { answer: string }).answer.trim().length > 0
        )
        .map((item: { question: string; answer: string }) => ({
          question: item.question.trim(),
          answer: item.answer.trim(),
        }));
    }

    if (body.socialMedia && typeof body.socialMedia === "object") {
      updateData.socialMedia = {
        facebook: typeof body.socialMedia.facebook === "string" ? body.socialMedia.facebook.trim() : "",
        twitter: typeof body.socialMedia.twitter === "string" ? body.socialMedia.twitter.trim() : "",
        instagram: typeof body.socialMedia.instagram === "string" ? body.socialMedia.instagram.trim() : "",
        linkedin: typeof body.socialMedia.linkedin === "string" ? body.socialMedia.linkedin.trim() : "",
      };
    }

    if (existingSettings) {
      await settingsCollection.updateOne({}, { $set: updateData });
    } else {
      await settingsCollection.insertOne({
        storeName: "PrintWibe",
        adminEmail: "",
        supportEmail: "",
        phone: "",
        whatsappNumber: "",
        address: "",
        city: "",
        state: "",
        country: "India",
        postalCode: "",
        businessHours: "",
        aboutUs: "",
        shippingCost: 0,
        lowStockThreshold: 5,
        currency: "INR",
        ...updateData,
        createdAt: new Date(),
      } as StoreSettings);
    }

    return NextResponse.json({
      message: "Settings updated successfully",
    });
  } catch (error) {
    console.error("Settings update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

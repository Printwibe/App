import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import type { StoreSettings } from "../v1/admin/settings/route";

/**
 * GET /api/settings
 * Get public store settings (no authentication required)
 * Used by frontend to display store information
 */
export async function GET() {
  try {
    const db = await getDatabase();
    const settingsCollection = db.collection<StoreSettings>("settings");

    // Get settings
    const settings = await settingsCollection.findOne({});

    if (!settings) {
      // Return clean Indian defaults if no settings document exists yet
      return NextResponse.json({
        settings: {
          storeName: "PrintWibe",
          supportEmail: "",
          phone: "",
          address: "",
          city: "",
          state: "",
          country: "India",
          postalCode: "",
          businessHours: "",
          aboutUs: "",
          currency: "INR",
          shippingCost: 0,
          paymentMethods: {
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
          },
          socialMedia: {},
        },
      });
    }

    // Return only public settings (exclude admin email and sensitive data)
    return NextResponse.json({
      settings: {
        storeName: settings.storeName,
        supportEmail: settings.supportEmail,
        phone: settings.phone,
        address: settings.address,
        city: settings.city,
        state: settings.state,
        country: settings.country,
        postalCode: settings.postalCode,
        businessHours: settings.businessHours,
        aboutUs: settings.aboutUs,
        currency: settings.currency,
        shippingCost: settings.shippingCost ?? 0,
        paymentMethods: settings.paymentMethods || {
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
        },
        socialMedia: settings.socialMedia || {},
        policies: settings.policies || {},
      },
    });
  } catch (error) {
    console.error("Public settings fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

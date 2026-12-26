import { NextResponse } from "next/server";
import { getPaymentSettings } from "@/lib/models/payment-settings";

// GET - Public payment settings for checkout (Razorpay & COD only)
export async function GET() {
  try {
    const settings = await getPaymentSettings();

    return NextResponse.json({
      razorpay: { enabled: settings?.razorpay?.enabled ?? true },
      cod: { enabled: settings?.cod?.enabled ?? true },
    });
  } catch (error) {
    console.error("Get payment settings error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

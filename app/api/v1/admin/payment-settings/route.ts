import { type NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth";
import {
  getPaymentSettings,
  updatePaymentSettings,
} from "@/lib/models/payment-settings";

function getAuthenticatedAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - Get payment settings (Razorpay & COD)
export async function GET(request: NextRequest) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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

// PUT - Update payment settings (Razorpay & COD only)
export async function PUT(request: NextRequest) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const razorpayEnabled =
      typeof body?.razorpay?.enabled === "boolean"
        ? body.razorpay.enabled
        : true;
    const codEnabled =
      typeof body?.cod?.enabled === "boolean" ? body.cod.enabled : true;

    const success = await updatePaymentSettings({
      razorpay: { enabled: razorpayEnabled },
      cod: { enabled: codEnabled },
    });

    if (!success) {
      return NextResponse.json(
        { error: "Failed to update settings" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Payment settings updated successfully",
      razorpay: { enabled: razorpayEnabled },
      cod: { enabled: codEnabled },
    });
  } catch (error) {
    console.error("Update payment settings error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

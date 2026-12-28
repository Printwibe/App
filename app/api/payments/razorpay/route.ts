import { type NextRequest, NextResponse } from "next/server";
import { reportError } from "@/lib/alerts";
import { getRequestUser } from "@/lib/auth";
import { CheckoutError } from "@/lib/checkout";
import { getPaymentSettings } from "@/lib/models/payment-settings";
import { getDatabase } from "@/lib/mongodb";
import { startOnlinePayment } from "@/lib/place-order";
import { limitRequest } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limited = await limitRequest("payment", String(user._id));
    if (limited) return limited;

    if ((await getPaymentSettings())?.razorpay?.enabled === false) {
      throw new CheckoutError("Online payment (Razorpay) is currently disabled.");
    }

    // Only the address and promo code are read; any client-sent amount is ignored.
    const body = await request.json().catch(() => null);
    const { razorpayOrder, keyId, totals } = await startOnlinePayment(
      db,
      user._id,
      body?.shippingAddress,
      body?.promoCode
    );

    return NextResponse.json({
      orderId: razorpayOrder.id,
      amount: Number(razorpayOrder.amount),
      currency: razorpayOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
      totals: {
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        tax: 0,
        total: totals.total,
      },
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    await reportError(error, "POST /api/payments/razorpay");
    return NextResponse.json({ error: "Payment initialization failed" }, { status: 500 });
  }
}

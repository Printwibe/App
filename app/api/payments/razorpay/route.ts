import { type NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getRequestUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { limitRequest } from "@/lib/rate-limit";
import { getPaymentSettings } from "@/lib/models/payment-settings";
import {
  calculateServerOrderTotals,
  CheckoutError,
  getRazorpayClientFactory,
  type RazorpayLike,
} from "@/lib/checkout";
import type { Cart } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limited = await limitRequest("payment", String(user._id));
    if (limited) return limited;

    const paymentSettings = await getPaymentSettings();
    if (paymentSettings?.razorpay?.enabled === false) {
      return NextResponse.json(
        { error: "Online payment (Razorpay) is currently disabled." },
        { status: 400 }
      );
    }

    let promoCode: string | undefined;
    try {
      const body = await request.json();
      if (typeof body?.promoCode === "string" && body.promoCode.trim()) {
        promoCode = body.promoCode.trim();
      }
      // Deliberately ignore any client-sent `amount`!
    } catch {
      // Allow empty POST body
    }

    const cart = await db
      .collection<Cart>("carts")
      .findOne({ userId: user._id });
    if (!cart || !cart.items || cart.items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    let totals;
    try {
      totals = await calculateServerOrderTotals(db, cart.items, promoCode);
    } catch (err) {
      if (err instanceof CheckoutError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      throw err;
    }

    if (promoCode && totals.promoError) {
      return NextResponse.json({ error: totals.promoError }, { status: 400 });
    }

    const keyId =
      paymentSettings?.razorpay?.keyId ||
      process.env.RAZORPAY_KEY_ID ||
      "rzp_test_dummy";
    const keySecret =
      paymentSettings?.razorpay?.keySecret ||
      process.env.RAZORPAY_KEY_SECRET ||
      "dummy_secret";

    const customFactory = getRazorpayClientFactory();
    const razorpay: RazorpayLike = customFactory
      ? customFactory({ key_id: keyId, key_secret: keySecret })
      : (new Razorpay({ key_id: keyId, key_secret: keySecret }) as unknown as RazorpayLike);

    const order = await razorpay.orders.create({
      amount: totals.amountInPaise,
      currency: "INR",
      receipt: `pw_${Date.now()}`,
    });

    return NextResponse.json({
      orderId: order.id,
      amount: Number(order.amount),
      currency: order.currency,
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
    console.error("Razorpay order error:", error);
    return NextResponse.json(
      { error: "Payment initialization failed" },
      { status: 500 }
    );
  }
}

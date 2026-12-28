import { type NextRequest, NextResponse } from "next/server";
import { reportError } from "@/lib/alerts";
import { CheckoutError, verifyHmacSignature } from "@/lib/checkout";
import { getDatabase } from "@/lib/mongodb";
import { completePaidOrder } from "@/lib/place-order";

const PAYMENT_EVENTS = ["payment.authorized", "payment.captured", "order.paid"];

/**
 * Razorpay calls this after every payment, so a paid order is created even if
 * the customer closes the browser. Any status other than 2xx makes Razorpay
 * send the event again later.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  }

  // The signature covers the exact bytes, so read text before parsing.
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyHmacSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody);
    const payment = event?.payload?.payment?.entity;
    if (!PAYMENT_EVENTS.includes(event?.event) || !payment?.id || !payment?.order_id) {
      return NextResponse.json({ received: true });
    }

    const db = await getDatabase();
    await completePaidOrder(db, String(payment.order_id), String(payment.id));
    return NextResponse.json({ received: true });
  } catch (error) {
    await reportError(error, "POST /api/webhooks/razorpay");
    // A payment that can never match an order must not be sent again for hours.
    if (error instanceof CheckoutError && error.status === 400) {
      return NextResponse.json({ received: true });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

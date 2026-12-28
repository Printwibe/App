import { type NextRequest, NextResponse } from "next/server";
import { reportError } from "@/lib/alerts";
import { getDatabase } from "@/lib/mongodb";
import { getRequestUser } from "@/lib/auth";
import type { Order } from "@/lib/types";
import { limitRequest } from "@/lib/rate-limit";
import { getPaymentSettings } from "@/lib/models/payment-settings";
import { CheckoutError, isAllowedPaymentMethod, verifyRazorpaySignature } from "@/lib/checkout";
import { completePaidOrder, getRazorpay, placeCodOrder } from "@/lib/place-order";

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limited = await limitRequest("order", String(user._id));
    if (limited) return limited;

    const body = await request.json();
    const { paymentMethod } = body;

    if (!isAllowedPaymentMethod(paymentMethod)) {
      throw new CheckoutError(
        "Unsupported payment method. Please choose Razorpay (UPI, Cards, Net Banking & Wallets) or Cash on Delivery."
      );
    }

    let order: Order;
    if (paymentMethod === "cod") {
      if ((await getPaymentSettings())?.cod?.enabled === false) {
        throw new CheckoutError("Cash on Delivery is currently disabled.");
      }
      order = await placeCodOrder(db, user, body.shippingAddress, body.promoCode);
    } else {
      // Items, prices and address come from the saved checkout session, never from this request.
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body;
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new CheckoutError("Missing Razorpay payment verification fields.");
      }
      const { keySecret } = await getRazorpay();
      const ids = [String(razorpayOrderId), String(razorpayPaymentId)] as const;
      if (!verifyRazorpaySignature(...ids, String(razorpaySignature), keySecret)) {
        throw new CheckoutError("Invalid Razorpay payment signature.");
      }
      order = await completePaidOrder(db, ...ids, user._id);
    }

    return NextResponse.json({
      message: "Order placed successfully",
      orderId: order.orderId,
      totals: {
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        tax: 0,
        total: order.total,
      },
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    await reportError(error, "POST /api/orders");
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orders = await db
      .collection<Order>("orders")
      .find({ userId: user._id })
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Orders fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

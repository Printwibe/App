import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { Notifications } from "@/lib/models/notifications";
import { getRequestUser } from "@/lib/auth";
import { holdsStock, restoreOrderStock } from "@/lib/checkout";
import type { Order } from "@/lib/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const order = await db.collection<Order>("orders").findOne({
      orderId: id,
      userId: new ObjectId(user._id),
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const cancellableStatuses = ["pending", "confirmed"];
    if (!cancellableStatuses.includes(order.orderStatus)) {
      return NextResponse.json(
        {
          error:
            "This order cannot be cancelled as it is already in processing or beyond",
        },
        { status: 400 }
      );
    }

    // Matching the status we just read lets only one of two parallel requests
    // cancel the order, so the stock is given back once.
    const result = await db.collection<Order>("orders").updateOne(
      { _id: order._id, orderStatus: order.orderStatus },
      {
        $set: {
          orderStatus: "cancelled",
          stockReserved: false,
          updatedAt: new Date(),
        },
      }
    );

    if (result.modifiedCount === 0) {
      return NextResponse.json(
        { error: "This order was just changed. Please refresh and try again." },
        { status: 409 }
      );
    }

    try {
      await Notifications.create({
        type: "order_cancelled",
        title: "Order Cancelled",
        message: `Order ${id} has been cancelled by customer. Total: ₹${order.total.toFixed(2)}`,
        orderId: order._id?.toString() || id,
        orderNumber: id,
        isRead: false,
      });
    } catch (notifErr) {
      console.error("Cancel notification error:", notifErr);
    }

    if (holdsStock(order) && Array.isArray(order.items)) {
      await restoreOrderStock(db, order.items);
    }

    return NextResponse.json({
      success: true,
      message: "Order cancelled successfully",
    });
  } catch (error) {
    console.error("Cancel order error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

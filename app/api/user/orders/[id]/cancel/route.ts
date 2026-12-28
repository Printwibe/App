import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { Notifications } from "@/lib/models/notifications";
import { getRequestUser } from "@/lib/auth";
import { restoreOrderStock } from "@/lib/checkout";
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

    const result = await db.collection<Order>("orders").updateOne(
      { orderId: id, userId: new ObjectId(user._id) },
      {
        $set: {
          orderStatus: "cancelled",
          updatedAt: new Date(),
        },
      }
    );

    if (result.modifiedCount === 0) {
      return NextResponse.json(
        { error: "Failed to cancel order" },
        { status: 500 }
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

    // Restore variant stock by canonical sku (legacy { size, color } fallback)
    if (order.orderStatus === "confirmed" && Array.isArray(order.items)) {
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

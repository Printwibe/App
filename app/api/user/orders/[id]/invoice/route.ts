import { type NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { createInvoiceResponse } from "@/lib/invoice-response";
import type { Order } from "@/lib/types";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const order = await db.collection<Order>("orders").findOne({
      orderId: id,
      userId: user._id,
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const settings = await db.collection("settings").findOne({});

    return createInvoiceResponse(order, user, settings);
  } catch (error) {
    console.error("Invoice generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate invoice" },
      { status: 500 },
    );
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { generateInvoiceHTML } from "@/lib/invoice";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const token = request.cookies.get("admin-token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminAuth = verifyAdminToken(token);
    if (!adminAuth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const db = await getDatabase();

    const orderQuery = ObjectId.isValid(id)
      ? { $or: [{ _id: new ObjectId(id) }, { orderId: id }] }
      : { orderId: id };

    const order = await db.collection("orders").findOne(orderQuery);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    let user: Record<string, unknown> | null = null;
    if (order.userId && ObjectId.isValid(String(order.userId))) {
      user = await db.collection("users").findOne(
        { _id: new ObjectId(String(order.userId)) },
        { projection: { password: 0 } },
      );
    }

    const settings = await db.collection("settings").findOne({});

    const invoiceHTML = generateInvoiceHTML(
      order,
      user ?? { name: "Customer", email: "" },
      settings,
    );

    return new NextResponse(invoiceHTML, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `inline; filename="invoice-${order.orderId}.html"`,
      },
    });
  } catch (error) {
    console.error("Admin invoice generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate invoice" },
      { status: 500 },
    );
  }
}

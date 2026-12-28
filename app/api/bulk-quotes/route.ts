import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { isOwnUpload } from "@/lib/artwork-url";
import { getDatabase } from "@/lib/mongodb";
import { createBulkInquirySchema } from "@/lib/validations";
import { Notifications } from "@/lib/models/notifications";
import {
  checkRateLimit,
  getIdentifier,
  getRateLimitHeaders,
} from "@/lib/rate-limit";
import type { BulkInquiry } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const ip = getIdentifier(request);
    const rateLimit = await checkRateLimit("bulkQuote", ip);
    const rlHeaders = getRateLimitHeaders(rateLimit.remaining, rateLimit.resetTime);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many bulk quote requests. Please try again later.",
          resetTime: new Date(rateLimit.resetTime).toISOString(),
        },
        { status: 429, headers: rlHeaders }
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400, headers: rlHeaders }
      );
    }

    const parsed = createBulkInquirySchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message || "Please check the required fields.",
          issues: parsed.error.issues,
        },
        { status: 400, headers: rlHeaders }
      );
    }

    const data = parsed.data;
    if (data.designFileUrl && !isOwnUpload(data.designFileUrl, "bulk-quotes")) {
      return NextResponse.json(
        { error: "Please attach your design file again." },
        { status: 400, headers: rlHeaders }
      );
    }
    const now = new Date();

    const doc: BulkInquiry = {
      name: data.name,
      phone: data.phone,
      email: data.email || undefined,
      companyName: data.companyName || undefined,
      productId:
        data.productId && ObjectId.isValid(data.productId)
          ? new ObjectId(data.productId)
          : undefined,
      productName: data.productName || undefined,
      categoryName: data.categoryName || undefined,
      quantity: data.quantity,
      neededBy: data.neededBy || undefined,
      designFileUrl: data.designFileUrl || undefined,
      designFileName: data.designFileName || undefined,
      notes: data.notes || undefined,
      status: "new",
      ownerNotes: "",
      createdAt: now,
      updatedAt: now,
    };

    const db = await getDatabase();
    const result = await db.collection<BulkInquiry>("bulkInquiries").insertOne(doc);
    const inquiryId = result.insertedId.toHexString();

    // Emit admin notification safely so notification errors never break submission
    try {
      const targetLabel = data.productName || data.categoryName || "Custom Bulk Order";
      await Notifications.create({
        type: "bulk_inquiry",
        title: "New Bulk Quote Request",
        message: `${data.name} requested ${data.quantity} × ${targetLabel}`,
        orderId: inquiryId,
        orderNumber: inquiryId,
        inquiryId,
        isRead: false,
      });
    } catch (notifErr) {
      console.error("Failed to create bulk inquiry notification:", notifErr);
    }

    return NextResponse.json(
      {
        message: "Bulk quote request submitted successfully",
        inquiryId,
        inquiry: {
          ...doc,
          _id: inquiryId,
          productId: doc.productId?.toHexString(),
        },
      },
      { status: 201, headers: rlHeaders }
    );
  } catch (error) {
    console.error("Bulk quote submission error:", error);
    return NextResponse.json(
      { error: "Failed to submit bulk quote request" },
      { status: 500 }
    );
  }
}

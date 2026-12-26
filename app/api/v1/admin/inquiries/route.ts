import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import type { BulkInquiry, ContactInquiry } from "@/lib/types";

function requireAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

/**
 * GET /api/v1/admin/inquiries?type=bulk|contact&status=all|new|contacted|quoted|closed&search=...
 * Returns inquiries sorted newest first along with tab counts.
 */
export async function GET(request: NextRequest) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const typeParam = searchParams.get("type") === "contact" ? "contact" : "bulk";
    const statusParam = searchParams.get("status")?.trim() || "";
    const searchParam = searchParams.get("search")?.trim() || "";

    const db = await getDatabase();
    const bulkCol = db.collection<BulkInquiry>("bulkInquiries");
    const contactCol = db.collection<ContactInquiry>("contacts");

    const filter: Record<string, unknown> = {};
    if (statusParam && statusParam !== "all") {
      filter.status = statusParam;
    }

    if (searchParam) {
      const regex = { $regex: searchParam, $options: "i" };
      if (typeParam === "bulk") {
        filter.$or = [
          { name: regex },
          { phone: regex },
          { email: regex },
          { companyName: regex },
          { productName: regex },
          { categoryName: regex },
        ];
      } else {
        filter.$or = [
          { name: regex },
          { phone: regex },
          { email: regex },
          { subject: regex },
          { message: regex },
        ];
      }
    }

    const [bulkTotal, bulkNew, contactTotal, contactNew, rawInquiries] =
      await Promise.all([
        bulkCol.countDocuments({}),
        bulkCol.countDocuments({ status: "new" }),
        contactCol.countDocuments({}),
        contactCol.countDocuments({ status: "new" }),
        (typeParam === "bulk" ? bulkCol : contactCol)
          .find(filter)
          .sort({ createdAt: -1 })
          .limit(200)
          .toArray(),
      ]);

    const inquiries = rawInquiries.map((item) => ({
      ...item,
      _id: item._id?.toString(),
      ...("productId" in item && item.productId
        ? { productId: item.productId.toString() }
        : {}),
    }));

    return NextResponse.json({
      type: typeParam,
      inquiries,
      counts: {
        bulk: bulkTotal,
        bulkNew,
        contact: contactTotal,
        contactNew,
      },
    });
  } catch (error) {
    console.error("Admin inquiries fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

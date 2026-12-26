import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { updateInquirySchema } from "@/lib/validations";

function requireAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

/**
 * PATCH /api/v1/admin/inquiries/[id]
 * Updates status and/or internal ownerNotes on a bulk or contact inquiry.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid inquiry ID" }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = updateInquirySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const { type, status, ownerNotes } = parsed.data;
    const collectionName = type === "contact" ? "contacts" : "bulkInquiries";

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (status !== undefined) updateFields.status = status;
    if (ownerNotes !== undefined) updateFields.ownerNotes = ownerNotes;

    const db = await getDatabase();
    const result = await db.collection(collectionName).findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateFields },
      { returnDocument: "after" }
    );

    if (!result) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }

    return NextResponse.json({
      message: "Inquiry updated successfully",
      inquiry: {
        ...result,
        _id: result._id.toString(),
        ...(result.productId ? { productId: result.productId.toString() } : {}),
      },
    });
  } catch (error) {
    console.error("Admin inquiry update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * DELETE /api/v1/admin/inquiries/[id]?type=bulk|contact
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid inquiry ID" }, { status: 400 });
    }

    const type = request.nextUrl.searchParams.get("type") === "contact" ? "contact" : "bulk";
    const collectionName = type === "contact" ? "contacts" : "bulkInquiries";

    const db = await getDatabase();
    const result = await db.collection(collectionName).deleteOne({
      _id: new ObjectId(id),
    });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Inquiry deleted successfully" });
  } catch (error) {
    console.error("Admin inquiry delete error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

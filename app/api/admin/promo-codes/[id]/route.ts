import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import type { PromoCode } from "@/lib/types";
import { ObjectId } from "mongodb";

function getAuthenticatedAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid promo code ID" }, { status: 400 });
    }

    const body = await request.json();
    const {
      code,
      description,
      discountType,
      discountValue,
      minOrderValue,
      maxDiscount,
      validFrom,
      validUntil,
      usageLimit,
      isActive,
    } = body;

    if (!code || typeof code !== "string" || !code.trim()) {
      return NextResponse.json({ error: "Code is required" }, { status: 400 });
    }

    const normalizedCode = code.trim().toUpperCase();

    const db = await getDatabase();

    const existingCode = await db.collection<PromoCode>("promoCodes").findOne({
      code: normalizedCode,
      _id: { $ne: new ObjectId(id) },
    });
    if (existingCode) {
      return NextResponse.json(
        { error: "Promo code already exists" },
        { status: 400 }
      );
    }

    await db.collection<PromoCode>("promoCodes").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          code: normalizedCode,
          description: description || "",
          discountType,
          discountValue: Number(discountValue),
          minOrderValue: Number(minOrderValue) || 0,
          maxDiscount:
            discountType === "percentage"
              ? Number(maxDiscount) || undefined
              : undefined,
          validFrom: new Date(validFrom),
          validUntil: new Date(validUntil),
          usageLimit: Number(usageLimit) || 1,
          isActive: isActive !== false,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({ message: "Promo code updated successfully" });
  } catch (error) {
    console.error("Promo code update error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!getAuthenticatedAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid promo code ID" }, { status: 400 });
    }

    const db = await getDatabase();
    await db
      .collection<PromoCode>("promoCodes")
      .deleteOne({ _id: new ObjectId(id) });

    return NextResponse.json({ message: "Promo code deleted successfully" });
  } catch (error) {
    console.error("Promo code deletion error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

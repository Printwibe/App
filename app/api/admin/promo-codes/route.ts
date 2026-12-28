import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { ensureIndexes, isDuplicate } from "@/lib/indexes";
import { requireAdmin } from "@/lib/admin-auth";
import type { PromoCode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const promoCodes = await db
      .collection<PromoCode>("promoCodes")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json(
      promoCodes.map((code) => ({
        ...code,
        _id: code._id?.toString(),
      }))
    );
  } catch (error) {
    console.error("Promo codes fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    const existingCode = await db
      .collection<PromoCode>("promoCodes")
      .findOne({ code: normalizedCode });
    if (existingCode) {
      return NextResponse.json(
        { error: "Promo code already exists" },
        { status: 400 }
      );
    }

    const newPromoCode: PromoCode = {
      code: normalizedCode,
      description: description || "",
      discountType,
      discountValue: Number(discountValue),
      minOrderValue: Number(minOrderValue) || 0,
      maxDiscount:
        discountType === "percentage" ? Number(maxDiscount) || undefined : undefined,
      validFrom: new Date(validFrom),
      validUntil: new Date(validUntil),
      usageLimit: Number(usageLimit) || 1,
      usedCount: 0,
      isActive: isActive !== false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await ensureIndexes(db);
    const result = await db
      .collection<PromoCode>("promoCodes")
      .insertOne(newPromoCode);

    return NextResponse.json({
      message: "Promo code created successfully",
      id: result.insertedId,
    });
  } catch (error) {
    if (isDuplicate(error, "code")) {
      return NextResponse.json({ error: "Promo code already exists" }, { status: 400 });
    }
    console.error("Promo code creation error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

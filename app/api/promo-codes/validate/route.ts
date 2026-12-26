import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { evaluatePromoCode } from "@/lib/checkout";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { code, orderValue } = body;

    if (!code || typeof orderValue !== "number" || !Number.isFinite(orderValue)) {
      return NextResponse.json(
        { error: "Code and order value are required" },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const result = await evaluatePromoCode(db, String(code), orderValue);

    if (!result.valid) {
      const status = result.error === "Invalid promo code" ? 404 : 400;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json({
      valid: true,
      discount: result.discount,
      code: result.code,
      description: result.description,
    });
  } catch (error) {
    console.error("Promo code validation error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

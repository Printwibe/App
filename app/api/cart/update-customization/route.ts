import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { verifyToken } from "@/lib/auth";
import { containsDataUrl } from "@/lib/customization";
import type { Cart } from "@/lib/types";

function getAuthenticatedUserId(request: NextRequest): ObjectId | null {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded?.userId || !ObjectId.isValid(decoded.userId)) return null;
  return new ObjectId(decoded.userId);
}

export async function PUT(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { itemIndex, customizationData } = body;

    if (typeof itemIndex !== "number" || !customizationData) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (containsDataUrl(customizationData)) {
      return NextResponse.json(
        {
          error:
            "Base64 data URLs are not allowed in cart customization. Please upload the file first.",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const cartsCollection = db.collection<Cart>("carts");

    await cartsCollection.updateOne(
      { userId },
      {
        $set: {
          [`items.${itemIndex}.customizationData`]: customizationData,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({ message: "Customization updated successfully" });
  } catch (error) {
    console.error("Cart customization update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

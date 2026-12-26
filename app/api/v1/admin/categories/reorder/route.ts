import { type NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { reorderCategoriesSchema } from "@/lib/validations";

function requireAdmin(request: NextRequest) {
  const token = request.cookies.get("admin-token")?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function PATCH(request: NextRequest) {
  try {
    if (!requireAdmin(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await request.json();
    const parsed = reorderCategoriesSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reorder payload" },
        { status: 400 }
      );
    }

    const { ids } = parsed.data;
    if (ids.some((id) => !ObjectId.isValid(id))) {
      return NextResponse.json({ error: "One or more category IDs are invalid" }, { status: 400 });
    }

    const db = await getDatabase();
    const now = new Date();
    const operations = ids.map((id, index) => ({
      updateOne: {
        filter: { _id: new ObjectId(id) },
        update: { $set: { sortOrder: index, updatedAt: now } },
      },
    }));

    await db.collection("categories").bulkWrite(operations);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin categories reorder error:", error);
    return NextResponse.json({ error: "Failed to reorder categories" }, { status: 500 });
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth";
import { seedDefaultCategories } from "@/lib/categories";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get("admin-token")?.value;
    if (!token || !verifyAdminToken(token)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const result = await seedDefaultCategories(db);

    return NextResponse.json({
      message: `Added ${result.created} starter ${result.created === 1 ? "category" : "categories"}.`,
      ...result,
    });
  } catch (error) {
    console.error("Admin category seed error:", error);
    return NextResponse.json(
      { error: "Failed to load starter categories" },
      { status: 500 }
    );
  }
}

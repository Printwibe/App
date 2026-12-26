import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { mergePublicSettings } from "@/lib/storefront";
import type { StoreSettings } from "../v1/admin/settings/route";

/**
 * GET /api/settings
 * Get public store settings (no authentication required)
 * Used by frontend to display store information and storefront controls
 */
export async function GET() {
  try {
    const db = await getDatabase();
    const settingsCollection = db.collection<StoreSettings>("settings");
    const settings = await settingsCollection.findOne({});

    return NextResponse.json({
      settings: mergePublicSettings(settings),
    });
  } catch (error) {
    console.error("Public settings fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

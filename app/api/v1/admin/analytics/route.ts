import { type NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ANALYTICS_RANGES, buildAnalyticsReport, type AnalyticsRange } from "@/lib/analytics-report";
import { getDatabase } from "@/lib/mongodb";

export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const range = (request.nextUrl.searchParams.get("range") ?? "30d") as AnalyticsRange;
    if (!ANALYTICS_RANGES.includes(range)) {
      return NextResponse.json({ error: "Unknown period" }, { status: 400 });
    }
    return NextResponse.json(await buildAnalyticsReport(await getDatabase(), range));
  } catch (error) {
    console.error("Admin analytics error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import type { LegalPage, LegalPageType } from "@/lib/types";

const VALID_TYPES: LegalPageType[] = ["terms", "privacy", "shipping", "returns"];

function isValidLegalType(value: string): value is LegalPageType {
  return (VALID_TYPES as string[]).includes(value);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    const db = await getDatabase();
    const legalPagesCollection = db.collection<LegalPage>("legalPages");

    if (type) {
      if (!isValidLegalType(type)) {
        return NextResponse.json(
          {
            error:
              "Invalid type. Must be one of: terms, privacy, shipping, returns",
          },
          { status: 400 }
        );
      }

      const legalPage = await legalPagesCollection.findOne({
        type,
        isActive: true,
      });

      if (!legalPage) {
        return NextResponse.json(
          { error: "Legal page not found" },
          { status: 404 }
        );
      }

      return NextResponse.json({ legalPage });
    }

    const legalPages = await legalPagesCollection
      .find({ isActive: true })
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({ legalPages });
  } catch (error) {
    console.error("Legal pages fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

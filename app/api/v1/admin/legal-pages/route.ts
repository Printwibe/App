import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/admin-auth";
import { sanitizePageHtml } from "@/lib/sanitize-page";
import type { LegalPage, LegalPageType } from "@/lib/types";

const VALID_TYPES: LegalPageType[] = ["terms", "privacy", "shipping", "returns"];

function isValidLegalType(value: string): value is LegalPageType {
  return (VALID_TYPES as string[]).includes(value);
}

export async function GET(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const legalPages = await db
      .collection<LegalPage>("legalPages")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({ legalPages });
  } catch (error) {
    console.error("Admin legal pages fetch error:", error);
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
    const { type, title } = body;
    const content = typeof body.content === "string" ? sanitizePageHtml(body.content) : "";

    if (!type || typeof title !== "string" || !title || !content) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    if (!isValidLegalType(type)) {
      return NextResponse.json(
        {
          error:
            "Invalid type. Must be one of: terms, privacy, shipping, returns",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const legalPagesCollection = db.collection<LegalPage>("legalPages");

    const existingPage = await legalPagesCollection.findOne({ type });

    if (existingPage) {
      const version = (existingPage.version || 1) + 1;
      const result = await legalPagesCollection.findOneAndUpdate(
        { type },
        {
          $set: {
            title,
            content,
            version,
            isActive: true,
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      );

      return NextResponse.json({
        message: "Legal page updated successfully",
        legalPage: result,
      });
    }

    const newLegalPage: LegalPage = {
      type,
      title,
      content,
      version: 1,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await legalPagesCollection.insertOne(newLegalPage);
    return NextResponse.json(
      {
        message: "Legal page created successfully",
        legalPage: { ...newLegalPage, _id: result.insertedId },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin legal page create/update error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { type, title, content, isActive } = body;

    if (!type) {
      return NextResponse.json({ error: "Type is required" }, { status: 400 });
    }

    if (!isValidLegalType(type)) {
      return NextResponse.json(
        {
          error:
            "Invalid type. Must be one of: terms, privacy, shipping, returns",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const legalPagesCollection = db.collection<LegalPage>("legalPages");

    const existingPage = await legalPagesCollection.findOne({ type });
    if (!existingPage) {
      return NextResponse.json(
        { error: "Legal page not found" },
        { status: 404 }
      );
    }

    const updateData: Partial<LegalPage> = {
      updatedAt: new Date(),
    };

    if (title !== undefined) updateData.title = String(title);
    if (content !== undefined) {
      updateData.content = sanitizePageHtml(String(content));
      updateData.version = (existingPage.version || 1) + 1;
    }
    if (isActive !== undefined) updateData.isActive = isActive === true;

    const result = await legalPagesCollection.findOneAndUpdate(
      { type },
      { $set: updateData },
      { returnDocument: "after" }
    );

    return NextResponse.json({
      message: "Legal page updated successfully",
      legalPage: result,
    });
  } catch (error) {
    console.error("Admin legal page update error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

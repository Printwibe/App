import { type NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"
import { deleteBlob, isOwnUpload } from "@/lib/artwork-url"

export async function DELETE(request: NextRequest) {
  try {
    // Verify Vercel Blob is configured
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        { error: "Storage not configured" },
        { status: 500 },
      )
    }

    if (!(await requireAdmin(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { url } = await request.json()

    // Only shop images, never customer artwork.
    if (!isOwnUpload(url, "products")) {
      return NextResponse.json(
        { error: "Only product images can be deleted here" },
        { status: 400 },
      )
    }

    // Delete from Vercel Blob
    await deleteBlob(url)

    return NextResponse.json({
      message: "Image deleted successfully",
    })
  } catch (error) {
    console.error("Admin image delete error:", error)
    return NextResponse.json(
      { error: "Delete failed. Please try again." },
      { status: 500 },
    )
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { getDatabase } from "@/lib/mongodb";

export const maxDuration = 300; // 5 minutes max

const DAY_MS = 24 * 60 * 60 * 1000;

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    return false;
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const providedSecret = authHeader.slice("Bearer ".length).trim();
  return providedSecret === expectedSecret;
}

function isVercelBlobUrl(url: unknown): url is string {
  return (
    typeof url === "string" &&
    (url.includes("blob.vercel-storage.com") ||
      url.includes("public.blob.vercel-storage.com"))
  );
}

/**
 * Cleanup old customized designs and payment screenshots from Vercel Blob.
 * - Delivered orders: cleanup designs after 180 days
 * - Cancelled orders: cleanup designs + legacy screenshots after 90 days
 *
 * Triggered by Vercel Cron via GET /api/cron/cleanup-designs.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const ordersCollection = db.collection("orders");

    const now = Date.now();
    const deliveredCutoff = new Date(now - 180 * DAY_MS);
    const cancelledCutoff = new Date(now - 90 * DAY_MS);

    let deletedCount = 0;
    let errorCount = 0;
    const deletedFiles: string[] = [];
    const errors: string[] = [];

    const deliveredOrders = await ordersCollection
      .find({
        orderStatus: "delivered",
        createdAt: { $lt: deliveredCutoff },
      })
      .toArray();

    for (const order of deliveredOrders) {
      try {
        if (Array.isArray(order.items)) {
          for (const item of order.items) {
            if (item.customDesignId) {
              try {
                const designUrl = `/uploads/designs/${item.customDesignId}`;
                await del(designUrl, {
                  token: process.env.BLOB_READ_WRITE_TOKEN,
                });
                deletedFiles.push(designUrl);
              } catch {
                // Design might have already been deleted
              }
            }

            if (Array.isArray(item.customizationData?.designLibrary)) {
              for (const design of item.customizationData.designLibrary) {
                if (isVercelBlobUrl(design?.url)) {
                  try {
                    await del(design.url, {
                      token: process.env.BLOB_READ_WRITE_TOKEN,
                    });
                    deletedFiles.push(design.url);
                  } catch {
                    // Design might have already been deleted
                  }
                }
              }
            }
          }
        }

        deletedCount++;
      } catch (error) {
        errorCount++;
        errors.push(`Order ${order._id}: ${String(error)}`);
      }
    }

    const cancelledOrders = await ordersCollection
      .find({
        orderStatus: "cancelled",
        createdAt: { $lt: cancelledCutoff },
      })
      .toArray();

    for (const order of cancelledOrders) {
      try {
        if (Array.isArray(order.items)) {
          for (const item of order.items) {
            if (item.customDesignId) {
              try {
                const designUrl = `/uploads/designs/${item.customDesignId}`;
                await del(designUrl, {
                  token: process.env.BLOB_READ_WRITE_TOKEN,
                });
                deletedFiles.push(designUrl);
              } catch {
                // Design might have already been deleted
              }
            }

            if (Array.isArray(item.customizationData?.designLibrary)) {
              for (const design of item.customizationData.designLibrary) {
                if (isVercelBlobUrl(design?.url)) {
                  try {
                    await del(design.url, {
                      token: process.env.BLOB_READ_WRITE_TOKEN,
                    });
                    deletedFiles.push(design.url);
                  } catch {
                    // Design might have already been deleted
                  }
                }
              }
            }
          }
        }

        const screenshotUrl = order.manualPaymentDetails?.screenshotUrl;
        if (isVercelBlobUrl(screenshotUrl)) {
          try {
            await del(screenshotUrl, {
              token: process.env.BLOB_READ_WRITE_TOKEN,
            });
            deletedFiles.push(screenshotUrl);
          } catch {
            // Screenshot might have already been deleted
          }
        }

        deletedCount++;
      } catch (error) {
        errorCount++;
        errors.push(`Order ${order._id}: ${String(error)}`);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Blob cleanup completed",
      summary: {
        deliveredOrdersProcessed: deliveredOrders.length,
        cancelledOrdersProcessed: cancelledOrders.length,
        ordersSuccessful: deletedCount,
        filesDeleted: deletedFiles.length,
        errors: errorCount,
        errorDetails: errors.length > 0 ? errors.slice(0, 10) : [],
      },
    });
  } catch (error) {
    console.error("Blob cleanup error:", error);
    return NextResponse.json(
      { error: "Cleanup failed", details: String(error) },
      { status: 500 }
    );
  }
}

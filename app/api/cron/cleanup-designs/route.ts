import { type NextRequest, NextResponse } from "next/server";
import { reportError } from "@/lib/alerts";
import { getDatabase } from "@/lib/mongodb";
import { customerFolder, deleteBlob, getArtworkUrls, isOwnUpload } from "@/lib/artwork-url";
import { secretsMatch } from "@/lib/secure-compare";
import type { CartItem, Order } from "@/lib/types";

type CleanupOrder = Pick<Order, "_id" | "userId" | "orderStatus" | "createdAt" | "manualPaymentDetails"> & {
  items?: Pick<CartItem, "customizationData">[];
};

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
  return secretsMatch(providedSecret, expectedSecret);
}

/**
 * Files of an order that may be deleted. The addresses came from the browser,
 * so only files in this customer's own folder count. Anything else, such as a
 * product photo or another customer's design, is left alone.
 */
function getDeletableFiles(order: CleanupOrder, includeLegacyScreenshot: boolean): string[] {
  const files = (Array.isArray(order.items) ? order.items : [])
    .flatMap((item) => getArtworkUrls(item.customizationData))
    .filter((url) => isOwnUpload(url, customerFolder(order.userId)));

  const screenshot = order.manualPaymentDetails?.screenshotUrl;
  if (includeLegacyScreenshot && isOwnUpload(screenshot, `payments/${order.userId}`)) {
    files.push(screenshot);
  }
  return [...new Set(files)].filter((url) => url.startsWith("https://"));
}

/**
 * Cleanup old customized designs and payment screenshots from Vercel Blob.
 * - Delivered orders: cleanup designs after 180 days
 * - Cancelled orders: cleanup designs + legacy screenshots after 90 days
 *
 * Triggered by Vercel Cron via GET /api/cron/cleanup-designs.
 */
async function cleanupOrderAssets(
  order: CleanupOrder,
  deletedFiles: string[],
  includeLegacyScreenshot: boolean,
): Promise<void> {
  for (const url of getDeletableFiles(order, includeLegacyScreenshot)) {
    try {
      await deleteBlob(url);
      deletedFiles.push(url);
    } catch {
      // The file might have already been deleted
    }
  }
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const ordersCollection = db.collection<CleanupOrder>("orders");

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

    const cancelledOrders = await ordersCollection
      .find({
        orderStatus: "cancelled",
        createdAt: { $lt: cancelledCutoff },
      })
      .toArray();

    const batches: Array<{ orders: CleanupOrder[]; includeLegacyScreenshot: boolean }> = [
      { orders: deliveredOrders, includeLegacyScreenshot: false },
      { orders: cancelledOrders, includeLegacyScreenshot: true },
    ];

    for (const batch of batches) {
      for (const order of batch.orders) {
        try {
          await cleanupOrderAssets(
            order,
            deletedFiles,
            batch.includeLegacyScreenshot,
          );
          deletedCount++;
        } catch (error) {
          errorCount++;
          console.error(`Blob cleanup failed for order ${order._id}:`, error);
          errors.push(`Order ${order._id}`);
        }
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
    await reportError(error, "cron cleanup-designs");
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}

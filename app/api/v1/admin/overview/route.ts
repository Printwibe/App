import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyAdminToken } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get("admin-token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const adminAuth = verifyAdminToken(token);
    if (!adminAuth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();

    const settings = await db.collection("settings").findOne({});
    const lowStockThreshold =
      typeof settings?.lowStockThreshold === "number" &&
      Number.isFinite(settings.lowStockThreshold) &&
      settings.lowStockThreshold >= 0
        ? settings.lowStockThreshold
        : 5;

    const [
      newOrders,
      pendingBulkInquiries,
      activeProducts,
      lowStockAgg,
      recentOrdersRaw,
      recentInquiriesRaw,
    ] = await Promise.all([
      db.collection("orders").countDocuments({ orderStatus: { $in: ["confirmed", "pending"] } }),
      db.collection("bulkInquiries").countDocuments({ status: "new" }),
      db.collection("products").countDocuments({ isActive: true }),
      db
        .collection("products")
        .aggregate([
          { $match: { isActive: true } },
          { $unwind: "$variants" },
          { $match: { "variants.stock": { $lte: lowStockThreshold } } },
          { $count: "count" },
        ])
        .toArray(),
      db
        .collection("orders")
        .aggregate([
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "users",
              localField: "userId",
              foreignField: "_id",
              as: "userDoc",
            },
          },
          {
            $addFields: {
              user: {
                $cond: [
                  { $gt: [{ $size: "$userDoc" }, 0] },
                  {
                    name: { $arrayElemAt: ["$userDoc.name", 0] },
                    email: { $arrayElemAt: ["$userDoc.email", 0] },
                  },
                  null,
                ],
              },
            },
          },
          { $project: { userDoc: 0 } },
        ])
        .toArray(),
      db
        .collection("bulkInquiries")
        .find({})
        .sort({ createdAt: -1 })
        .limit(5)
        .toArray(),
    ]);

    const lowStockVariants = lowStockAgg[0]?.count ?? 0;

    return NextResponse.json({
      counts: {
        newOrders,
        pendingBulkInquiries,
        lowStockVariants,
        activeProducts,
      },
      lowStockThreshold,
      recentOrders: recentOrdersRaw.map((o) => ({
        ...o,
        _id: o._id?.toString(),
        userId: o.userId?.toString(),
      })),
      recentInquiries: recentInquiriesRaw.map((i) => ({
        ...i,
        _id: i._id?.toString(),
        productId: i.productId?.toString(),
      })),
    });
  } catch (error) {
    console.error("Admin overview fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

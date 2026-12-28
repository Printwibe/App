import { connectDB, getDatabase } from "@/lib/mongodb"
import { requireAdmin } from "@/lib/admin-auth"
import { holdsStock, reserveOrderStock, restoreOrderStock } from "@/lib/checkout"
import { sendOrderShippedEmail } from "@/lib/email"
import { buildOrderLookupQuery } from "@/lib/orders"
import { type NextRequest, NextResponse } from "next/server"
import type { Order as OrderType } from "@/lib/types"
import { ObjectId } from "mongodb"

const validStatuses = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]
const validPaymentStatuses = ["pending", "paid", "failed"]

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await requireAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params

    await connectDB()
    const db = await getDatabase()
    const orderQuery = buildOrderLookupQuery(id)

    const orders = await db
      .collection<OrderType>("orders")
      .aggregate([
        { $match: orderQuery },
        { $limit: 1 },
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },
        {
          $unwind: {
            path: "$user",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            "user.password": 0,
          },
        },
      ])
      .toArray()

    const order = orders[0]
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    // Safely enrich product images/names for items with valid productId
    const productsCollection = db.collection("products")
    if (Array.isArray(order.items)) {
      for (const item of order.items) {
        if (item.productId && ObjectId.isValid(String(item.productId))) {
          const product = await productsCollection.findOne({
            _id: new ObjectId(String(item.productId)),
          })
          if (product) {
            item.name = item.name || product.name || "Product"
            item.productImage = product.images?.[0] || item.productImage || null
          }
        }
      }
    }

    return NextResponse.json({ order })
  } catch (error) {
    console.error("Get order error:", error)
    return NextResponse.json({ error: "Failed to fetch order" }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await requireAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const { status, paymentStatus, tracking } = body

    const { id } = await params

    await connectDB()
    const db = await getDatabase()

    // Get the current order first
    const orderQuery = buildOrderLookupQuery(id)
    const currentOrder = await db.collection<OrderType>("orders").findOne(orderQuery)
    if (!currentOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    }
    const unsetData: Record<string, "" | 1> = {}

    let transitionedToShipped = false

    // Handle order status changes with inventory management
    if (status && status !== currentOrder.orderStatus) {
      if (!validStatuses.includes(status)) {
        return NextResponse.json({ error: "Invalid order status" }, { status: 400 })
      }

      const oldStatus = currentOrder.orderStatus
      updateData.orderStatus = status
      if (status === "shipped" && oldStatus !== "shipped") {
        transitionedToShipped = true
      }
      
      // Auto-update payment status to paid when order is delivered
      if (status === "delivered") {
        updateData.paymentStatus = "paid"
      }
    }

    // Handle payment status changes
    if (paymentStatus && paymentStatus !== currentOrder.paymentStatus) {
      if (!validPaymentStatuses.includes(paymentStatus)) {
        return NextResponse.json({ error: "Invalid payment status" }, { status: 400 })
      }

      updateData.paymentStatus = paymentStatus

      // If payment failed and order isn't cancelled, cancel order and restore inventory
      if (paymentStatus === "failed" && currentOrder.orderStatus !== "cancelled") {
        updateData.orderStatus = "cancelled"
      }
    }

    // Handle optional courier/tracking details
    let nextTracking: OrderType["tracking"] | undefined = currentOrder.tracking
    if (tracking !== undefined) {
      if (tracking === null) {
        unsetData.tracking = ""
        nextTracking = undefined
      } else if (typeof tracking !== "object" || Array.isArray(tracking)) {
        return NextResponse.json({ error: "Invalid tracking payload" }, { status: 400 })
      } else {
        const courierName =
          typeof tracking.courierName === "string"
            ? tracking.courierName.trim()
            : (currentOrder.tracking?.courierName ?? "").trim()
        const trackingNumber =
          typeof tracking.trackingNumber === "string"
            ? tracking.trackingNumber.trim()
            : (currentOrder.tracking?.trackingNumber ?? "").trim()
        const trackingUrl =
          typeof tracking.trackingUrl === "string"
            ? tracking.trackingUrl.trim()
            : (currentOrder.tracking?.trackingUrl ?? "").trim()

        if (trackingUrl && !isValidHttpUrl(trackingUrl)) {
          return NextResponse.json(
            { error: "Tracking URL must be a valid http:// or https:// URL" },
            { status: 400 }
          )
        }

        if (!courierName && !trackingNumber && !trackingUrl) {
          unsetData.tracking = ""
          nextTracking = undefined
        } else {
          const trackingObj: NonNullable<OrderType["tracking"]> = {
            ...(courierName ? { courierName } : {}),
            ...(trackingNumber ? { trackingNumber } : {}),
            ...(trackingUrl ? { trackingUrl } : {}),
            updatedAt: new Date(),
          }
          updateData.tracking = trackingObj
          nextTracking = trackingObj
        }
      }
    }

    if (Object.keys(updateData).length === 1 && Object.keys(unsetData).length === 0) {
      return NextResponse.json({ error: "No valid update fields provided" }, { status: 400 })
    }

    const shouldRestoreStock = updateData.orderStatus === "cancelled" && holdsStock(currentOrder)
    if (updateData.orderStatus === "cancelled") updateData.stockReserved = false

    // An order without reserved stock (paid while selling out, or cancelled before)
    // must take its stock before it can go ahead.
    const nextStatus = updateData.orderStatus as string | undefined
    const mustReserveStock =
      currentOrder.stockReserved === false &&
      nextStatus !== undefined &&
      !["pending", "cancelled"].includes(nextStatus)
    if (mustReserveStock) {
      const unavailable = await reserveOrderStock(db, currentOrder.items)
      if (unavailable) {
        return NextResponse.json(
          { error: `Not enough stock for ${unavailable.name}. Please restock it first.` },
          { status: 409 }
        )
      }
      updateData.stockReserved = true
    }
    // Moving the order on or cancelling it means the admin has handled the problem.
    if (nextStatus && nextStatus !== "pending") unsetData.attention = ""

    const updateOps: Record<string, unknown> = { $set: updateData }
    if (Object.keys(unsetData).length > 0) {
      updateOps.$unset = unsetData
    }

    const order = await db
      .collection<OrderType>("orders")
      .findOneAndUpdate(
        // If the status changed since we read it, the stock could be given back twice.
        { _id: currentOrder._id, orderStatus: currentOrder.orderStatus },
        updateOps,
        { returnDocument: "after" }
      )

    if (!order) {
      if (mustReserveStock) await restoreOrderStock(db, currentOrder.items)
      return NextResponse.json(
        { error: "This order was just changed. Please refresh and try again." },
        { status: 409 }
      )
    }

    if (shouldRestoreStock && Array.isArray(currentOrder.items)) {
      await restoreOrderStock(db, currentOrder.items)
    }

    // Best-effort shipping notification email when transitioning to "shipped"
    if (transitionedToShipped && currentOrder.userId && ObjectId.isValid(String(currentOrder.userId))) {
      try {
        const customer = await db
          .collection("users")
          .findOne(
            { _id: new ObjectId(String(currentOrder.userId)) },
            { projection: { name: 1, email: 1 } }
          )
        if (customer?.email) {
          const storeSettings = await db
            .collection("settings")
            .findOne({}, { projection: { storeName: 1, supportEmail: 1 } })
          await sendOrderShippedEmail({
            orderNumber: currentOrder.orderId,
            customerEmail: String(customer.email),
            customerName: String(customer.name || "Customer"),
            storeName:
              typeof storeSettings?.storeName === "string"
                ? storeSettings.storeName
                : undefined,
            supportEmail:
              typeof storeSettings?.supportEmail === "string"
                ? storeSettings.supportEmail
                : undefined,
            courierName: nextTracking?.courierName,
            trackingNumber: nextTracking?.trackingNumber,
            trackingUrl: nextTracking?.trackingUrl,
          })
        }
      } catch (emailError) {
        console.error("Failed to trigger shipping notification email:", emailError)
      }
    }

    return NextResponse.json({ order, message: "Order updated successfully" })
  } catch (error) {
    console.error("Update order error:", error)
    return NextResponse.json({ error: "Failed to update order" }, { status: 500 })
  }
}

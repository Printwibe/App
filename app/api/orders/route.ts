import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import type { Order, Cart, CustomDesign } from "@/lib/types";
import { put } from "@vercel/blob";
import { limitRequest } from "@/lib/rate-limit";
import { Notifications } from "@/lib/models/notifications";
import { getPaymentSettings } from "@/lib/models/payment-settings";
import {
  calculateServerOrderTotals,
  CheckoutError,
  claimPromoCodeUsage,
  deductOrderStock,
  getRequestUser,
  isAllowedPaymentMethod,
  releasePromoCodeUsage,
  verifyRazorpaySignature,
} from "@/lib/checkout";
import {
  sendOrderConfirmationEmail,
  sendAdminOrderNotification,
} from "@/lib/email";

function generateOrderId(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, "0");
  return `PW-${year}-${random}`;
}

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user = await getRequestUser(request, db);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limited = await limitRequest("order", String(user._id));
    if (limited) return limited;

    const body = await request.json();
    const {
      paymentMethod,
      shippingAddress,
      razorpayPaymentId,
      razorpayOrderId,
      razorpaySignature,
      promoCode,
    } = body;

    if (!isAllowedPaymentMethod(paymentMethod)) {
      return NextResponse.json(
        {
          error:
            "Unsupported payment method. Please choose Razorpay (UPI, Cards, Net Banking & Wallets) or Cash on Delivery.",
        },
        { status: 400 }
      );
    }

    // Honor enabled state from payment settings
    const paymentSettings = await getPaymentSettings();
    const razorpayEnabled = paymentSettings?.razorpay?.enabled ?? true;
    const codEnabled = paymentSettings?.cod?.enabled ?? true;

    if (paymentMethod === "razorpay" && !razorpayEnabled) {
      return NextResponse.json(
        { error: "Online payment (Razorpay) is currently disabled." },
        { status: 400 }
      );
    }
    if (paymentMethod === "cod" && !codEnabled) {
      return NextResponse.json(
        { error: "Cash on Delivery is currently disabled." },
        { status: 400 }
      );
    }

    if (
      !shippingAddress ||
      !shippingAddress.house ||
      !shippingAddress.street ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.postalCode
    ) {
      return NextResponse.json(
        { error: "Please provide a complete shipping address." },
        { status: 400 }
      );
    }

    // Verify Razorpay HMAC signature strictly BEFORE creating any paid order
    if (paymentMethod === "razorpay") {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return NextResponse.json(
          { error: "Missing Razorpay payment verification fields." },
          { status: 400 }
        );
      }

      const secret =
        paymentSettings?.razorpay?.keySecret ||
        process.env.RAZORPAY_KEY_SECRET ||
        "";
      const isValid = verifyRazorpaySignature(
        String(razorpayOrderId),
        String(razorpayPaymentId),
        String(razorpaySignature),
        secret
      );
      if (!isValid) {
        return NextResponse.json(
          { error: "Invalid Razorpay payment signature." },
          { status: 400 }
        );
      }
    }

    // Get user's cart
    const cart = await db
      .collection<Cart>("carts")
      .findOne({ userId: user._id });
    if (!cart || cart.items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    // Compute authoritative GST-inclusive totals strictly from MongoDB.
    // Ignores any client-sent unitPrice, customizationFee, discount, shippingCost, or total.
    let totals;
    try {
      totals = await calculateServerOrderTotals(db, cart.items, promoCode);
    } catch (err) {
      if (err instanceof CheckoutError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      throw err;
    }

    // If a promo code was supplied and is invalid/exhausted, reject explicitly
    if (typeof promoCode === "string" && promoCode.trim().length > 0 && totals.promoError) {
      return NextResponse.json({ error: totals.promoError }, { status: 400 });
    }

    // Check variant stock availability
    for (const priced of totals.items) {
      if (priced.matchedVariant.stock < priced.quantity) {
        const label =
          priced.variant.sku ||
          `${priced.variant.size} - ${priced.variant.color}`;
        return NextResponse.json(
          {
            error: `Insufficient stock for ${priced.name} (${label}). Available: ${priced.matchedVariant.stock}`,
          },
          { status: 400 }
        );
      }
    }

    // Generate order ID early for blob path
    const orderId = generateOrderId();

    // Upload any legacy base64 designs to Vercel Blob (modern uploads already store Blob URLs)
    const uploadedDesignsMap = new Map<number, any>();
    const uploadFailures: string[] = [];

    for (let i = 0; i < cart.items.length; i++) {
      const item = cart.items[i];

      if (
        item.customizationData &&
        Array.isArray(item.customizationData.designLibrary) &&
        item.customizationData.viewDesigns &&
        item.customizationData.designLibrary.some((d: any) =>
          typeof d?.url === "string" && d.url.startsWith("data:")
        )
      ) {
        const uploadedDesigns: Record<number, any> = {};
        const expectedViews = Object.keys(item.customizationData.viewDesigns).length;
        const designMap = new Map(
          item.customizationData.designLibrary.map((design: any) => [
            design.id,
            design,
          ])
        );

        for (const [viewIndex, viewDesign] of Object.entries(
          item.customizationData.viewDesigns
        ) as [string, any][]) {
          const libraryDesign = designMap.get(viewDesign.designId);
          if (!libraryDesign || !libraryDesign.url?.startsWith("data:")) continue;

          try {
            const base64Data = libraryDesign.url.split(",")[1];
            const byteArray = Buffer.from(base64Data, "base64");
            const fileBlob = new Blob([byteArray], { type: "image/png" });

            const timestamp = Date.now();
            const sanitizedFilename = libraryDesign.name.replace(
              /[^a-zA-Z0-9.-]/g,
              "_"
            );
            const blobPath = `designs/${user._id}/orders/${orderId}/view-${viewIndex}/${timestamp}-${sanitizedFilename}`;

            const blob = await put(blobPath, fileBlob, { access: "public" });

            let previewBlobUrl = null;
            if (viewDesign.preview && viewDesign.preview.startsWith("data:")) {
              try {
                const previewBase64 = viewDesign.preview.split(",")[1];
                const previewByteArray = Buffer.from(previewBase64, "base64");
                const previewBlob = new Blob([previewByteArray], {
                  type: "image/png",
                });
                const previewBlobPath = `designs/${user._id}/orders/${orderId}/view-${viewIndex}/${timestamp}-preview-${sanitizedFilename}`;
                const previewUpload = await put(previewBlobPath, previewBlob, {
                  access: "public",
                });
                previewBlobUrl = previewUpload.url;
              } catch (previewError) {
                console.error(
                  `Failed to upload preview for view ${viewIndex}:`,
                  previewError
                );
              }
            }

            const newDesign: CustomDesign = {
              userId: user._id!,
              productId: item.productId,
              fileName: libraryDesign.name,
              fileUrl: blob.url,
              fileType: "image/png",
              fileSize: fileBlob.size,
              dimensions: { width: 500, height: 500 },
              printArea: {
                x: viewDesign.customPosition.x,
                y: viewDesign.customPosition.y,
                width: viewDesign.customPosition.width,
                height: viewDesign.customPosition.height,
              },
              customPosition: viewDesign.customPosition,
              designType: `view-${viewIndex}`,
              orderId,
              savedToLibrary: false,
              status: "pending",
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            const result = await db
              .collection<CustomDesign>("customDesigns")
              .insertOne(newDesign);

            uploadedDesigns[Number.parseInt(viewIndex, 10)] = {
              designId: result.insertedId.toString(),
              fileUrl: blob.url,
              fileName: newDesign.fileName,
              customPosition: viewDesign.customPosition,
              previewUrl: previewBlobUrl,
            };
          } catch (uploadError) {
            console.error(
              `Failed to upload design for view ${viewIndex}:`,
              uploadError
            );
            uploadFailures.push(
              `Item ${i + 1} - View ${Number.parseInt(viewIndex, 10) + 1}: ${
                uploadError instanceof Error
                  ? uploadError.message
                  : "Upload failed"
              }`
            );
          }
        }

        const uploadedCount = Object.keys(uploadedDesigns).length;
        if (uploadedCount < expectedViews) {
          uploadFailures.push(
            `Item ${i + 1}: Only ${uploadedCount} of ${expectedViews} designs uploaded successfully`
          );
        }

        uploadedDesignsMap.set(i, {
          viewDesigns: uploadedDesigns,
          notes: item.customizationData.notes,
        });
      } else if (item.customizationData) {
        // Modern Blob-backed customizationData
        uploadedDesignsMap.set(i, {
          viewDesigns: item.customizationData.viewDesigns,
          uploads: item.customizationData.uploads,
          placement: item.customizationData.placement,
          mode: item.customizationData.mode,
          notes: item.customizationData.notes,
        });
      }
    }

    if (uploadFailures.length > 0) {
      return NextResponse.json(
        {
          error: "Failed to upload custom designs. Please try again.",
          details: uploadFailures,
        },
        { status: 500 }
      );
    }

    const orderItems = totals.items.map((priced, index) => {
      const uploadedDesigns = uploadedDesignsMap.get(index);
      const rawItem = cart.items[index];

      return {
        productId: priced.productId,
        name: priced.name,
        variant: priced.variant,
        quantity: priced.quantity,
        isCustomized: priced.isCustomized,
        viewDesigns: uploadedDesigns?.viewDesigns || undefined,
        customizationNotes: uploadedDesigns?.notes || undefined,
        customizationData: rawItem?.customizationData || undefined,
        unitPrice: priced.unitPrice,
        customizationFee: priced.customizationFee,
        itemTotal: priced.itemTotal,
      };
    });

    const order: Order = {
      orderId,
      userId: user._id!,
      items: orderItems,
      shippingAddress: {
        type: shippingAddress.type || "home",
        house: String(shippingAddress.house).trim(),
        street: String(shippingAddress.street).trim(),
        city: String(shippingAddress.city).trim(),
        state: String(shippingAddress.state).trim(),
        postalCode: String(shippingAddress.postalCode).trim(),
        country: shippingAddress.country || "India",
        isDefault: Boolean(shippingAddress.isDefault),
      },
      paymentMethod,
      paymentStatus: paymentMethod === "razorpay" ? "paid" : "pending",
      razorpayOrderId:
        paymentMethod === "razorpay" ? String(razorpayOrderId) : undefined,
      razorpayPaymentId:
        paymentMethod === "razorpay" ? String(razorpayPaymentId) : undefined,
      orderStatus: "confirmed",
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      tax: 0,
      discount: totals.discount,
      promoCode: totals.appliedPromoCode,
      total: totals.total,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Atomically enforce promo usageLimit and increment usedCount right before order insertion
    let promoClaimed = false;
    if (totals.appliedPromoCode) {
      const claimed = await claimPromoCodeUsage(db, totals.appliedPromoCode);
      if (!claimed) {
        return NextResponse.json(
          { error: "This promo code has reached its usage limit or is no longer valid." },
          { status: 400 }
        );
      }
      promoClaimed = true;
    }

    let insertResult;
    try {
      insertResult = await db.collection<Order>("orders").insertOne(order);
    } catch (insertError) {
      if (promoClaimed && totals.appliedPromoCode) {
        try {
          await releasePromoCodeUsage(db, totals.appliedPromoCode);
        } catch (rollbackErr) {
          console.error("Promo usage rollback failed:", rollbackErr);
        }
      }
      throw insertError;
    }

    // Deduct inventory by canonical sku (legacy { size, color } fallback)
    await deductOrderStock(
      db,
      totals.items.map((item) => ({
        productId: item.productId,
        variant: item.variant,
        quantity: item.quantity,
      }))
    );

    // Clear cart
    await db.collection<Cart>("carts").deleteOne({ userId: user._id });

    const hasCustomizedItems = totals.items.some((item) => item.isCustomized);

    try {
      await Notifications.create({
        type: hasCustomizedItems ? "customized_order" : "new_order",
        title: hasCustomizedItems ? "New Customized Order" : "New Order Placed",
        message: `Order ${orderId} has been placed${
          hasCustomizedItems ? " with custom designs" : ""
        }. Total: ₹${totals.total.toFixed(2)}`,
        orderId: insertResult.insertedId.toString(),
        orderNumber: orderId,
        isRead: false,
      });
    } catch (notifErr) {
      console.error("Notification creation error:", notifErr);
    }

    try {
      const storeSettings = await db
        .collection("settings")
        .findOne({}, { projection: { storeName: 1, supportEmail: 1 } });
      const emailData = {
        orderId: insertResult.insertedId.toString(),
        orderNumber: orderId,
        customerEmail: user.email,
        customerName: user.name || "Customer",
        total: totals.total,
        storeName:
          typeof storeSettings?.storeName === "string"
            ? storeSettings.storeName
            : undefined,
        supportEmail:
          typeof storeSettings?.supportEmail === "string"
            ? storeSettings.supportEmail
            : undefined,
        items: totals.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          customizationFee: item.customizationFee,
        })),
        shippingAddress: order.shippingAddress,
        paymentMethod,
        customizedItems: hasCustomizedItems,
      };
      await sendOrderConfirmationEmail(emailData);
      await sendAdminOrderNotification(emailData);
    } catch (emailErr) {
      console.error("Order email notification error:", emailErr);
    }

    return NextResponse.json({
      message: "Order placed successfully",
      orderId,
      totals: {
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        tax: 0,
        total: totals.total,
      },
    });
  } catch (error) {
    console.error("Order creation error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const db = await getDatabase();
    const user =
      (await getRequestUser(request, db)) ?? (await getCurrentUser());
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orders = await db
      .collection<Order>("orders")
      .find({ userId: user._id })
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Orders fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

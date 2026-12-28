import crypto from "node:crypto";
import Razorpay from "razorpay";
import { hasForeignArtwork } from "@/lib/artwork-url";
import { MongoServerError, type Db, type ObjectId, type WithId } from "mongodb";
import {
  calculateServerOrderTotals,
  CheckoutError,
  claimPromoCodeUsage,
  getRazorpayClientFactory,
  releasePromoCodeUsage,
  reserveOrderStock,
  restoreOrderStock,
  type RazorpayLike,
} from "@/lib/checkout";
import { containsDataUrl } from "@/lib/customization";
import { sendAdminOrderNotification, sendOrderConfirmationEmail } from "@/lib/email";
import { ensureIndexes } from "@/lib/indexes";
import { Notifications } from "@/lib/models/notifications";
import { getPaymentSettings } from "@/lib/models/payment-settings";
import type { Address, Cart, Order, User } from "@/lib/types";
import { addressSchema } from "@/lib/validations";

/** Everything the server decided about an order before it is placed. */
type OrderDraft = Pick<
  Order,
  | "userId"
  | "items"
  | "shippingAddress"
  | "subtotal"
  | "shipping"
  | "tax"
  | "discount"
  | "promoCode"
  | "total"
>;

/**
 * Saved when an online payment starts. The order is later built from this
 * record only, so a payment can never be used for another cart, another
 * customer or a second order.
 */
interface CheckoutSession {
  _id: string; // Razorpay order ID
  userId: ObjectId;
  draft: OrderDraft;
  amountInPaise: number;
  cartUpdatedAt: Date;
  status: "open" | "processing" | "done";
  claimedAt?: Date;
  createdAt: Date;
}

/** A crashed attempt may be retried after this time. */
const CLAIM_TIMEOUT_MS = 2 * 60 * 1000;

const sessions = (db: Db) => db.collection<CheckoutSession>("checkoutSessions");

function parseShippingAddress(raw: unknown): Address {
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CheckoutError(
      `Please provide a complete shipping address. ${parsed.error.issues[0]?.message ?? ""}`.trim()
    );
  }
  return parsed.data;
}

/** Prices the customer's saved cart. Nothing in the result comes from the request except the address. */
export async function createOrderDraft(
  db: Db,
  userId: ObjectId,
  rawAddress: unknown,
  rawPromoCode: unknown
) {
  const shippingAddress = parseShippingAddress(rawAddress);
  const promoCode = typeof rawPromoCode === "string" ? rawPromoCode.trim() : "";

  const cart = await db.collection<Cart>("carts").findOne({ userId });
  if (!cart?.items?.length) throw new CheckoutError("Cart is empty");
  if (cart.items.some((item) => containsDataUrl(item.customizationData))) {
    throw new CheckoutError(
      "A design in your cart was saved in an old format. Please remove that item and add it again."
    );
  }
  if (cart.items.some((item) => hasForeignArtwork(item.customizationData, userId))) {
    throw new CheckoutError(
      "A design in your cart is no longer available. Please remove that item and add it again."
    );
  }

  const totals = await calculateServerOrderTotals(db, cart.items, promoCode);
  if (promoCode && totals.promoError) throw new CheckoutError(totals.promoError);

  const draft: OrderDraft = {
    userId,
    items: totals.items.map((priced) => {
      const { customizationData } = priced;
      return {
        productId: priced.productId,
        name: priced.name,
        variant: priced.variant,
        quantity: priced.quantity,
        isCustomized: priced.isCustomized,
        viewDesigns: customizationData?.viewDesigns || undefined,
        customizationNotes: customizationData?.notes || undefined,
        customizationData: customizationData || undefined,
        unitPrice: priced.unitPrice,
        customizationFee: priced.customizationFee,
        itemTotal: priced.itemTotal,
      };
    }),
    shippingAddress,
    subtotal: totals.subtotal,
    shipping: totals.shipping,
    tax: 0,
    discount: totals.discount,
    promoCode: totals.appliedPromoCode,
    total: totals.total,
  };
  return { draft, totals, cartUpdatedAt: cart.updatedAt };
}

function outOfStockError(item: { name: string; variant: Order["items"][number]["variant"] }) {
  const { sku, size, color } = item.variant;
  return new CheckoutError(`Insufficient stock for ${item.name} (${sku || `${size} - ${color}`}).`);
}

export async function getRazorpay() {
  const settings = (await getPaymentSettings())?.razorpay;
  const keyId = settings?.keyId || process.env.RAZORPAY_KEY_ID;
  const keySecret = settings?.keySecret || process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new CheckoutError("Online payment is not available right now.", 503);
  }
  const config = { key_id: keyId, key_secret: keySecret };
  const factory = getRazorpayClientFactory();
  const client = factory ? factory(config) : (new Razorpay(config) as unknown as RazorpayLike);
  return { client, keyId, keySecret };
}

/** Starts an online payment and remembers exactly what is being paid for. */
export async function startOnlinePayment(
  db: Db,
  userId: ObjectId,
  address: unknown,
  promoCode: unknown
) {
  const { draft, totals, cartUpdatedAt } = await createOrderDraft(db, userId, address, promoCode);
  // Do not take money for something that is already sold out.
  const soldOut = totals.items.find((item) => item.matchedVariant.stock < item.quantity);
  if (soldOut) throw outOfStockError(soldOut);

  const { client, keyId } = await getRazorpay();
  const razorpayOrder = await client.orders.create({
    amount: totals.amountInPaise,
    currency: "INR",
    receipt: `pw_${Date.now()}`,
  });
  await ensureIndexes(db);
  await sessions(db).insertOne({
    _id: razorpayOrder.id,
    userId,
    draft,
    amountInPaise: totals.amountInPaise,
    cartUpdatedAt,
    status: "open",
    createdAt: new Date(),
  });
  return { razorpayOrder, keyId, totals };
}

function generateOrderId(): string {
  const random = crypto.randomInt(100_000_000).toString().padStart(8, "0");
  return `PW-${new Date().getFullYear()}-${random}`;
}

/** Saves the order, and picks another number in the rare case that one is taken. */
async function insertOrder(db: Db, order: Order): Promise<WithId<Order>> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { insertedId } = await db.collection<Order>("orders").insertOne(order);
      return { ...order, _id: insertedId };
    } catch (error) {
      const numberTaken =
        error instanceof MongoServerError && error.code === 11000 && error.keyPattern?.orderId;
      if (!numberTaken || attempt === 5) throw error;
      order = { ...order, orderId: generateOrderId() };
    }
  }
}

/** Reserves stock, uses the promo code and saves the order. Undoes everything on failure. */
async function saveOrder(
  db: Db,
  draft: OrderDraft,
  payment: Pick<Order, "paymentMethod" | "paymentStatus" | "razorpayOrderId" | "razorpayPaymentId">
): Promise<WithId<Order>> {
  await ensureIndexes(db);
  const isPaid = payment.paymentStatus === "paid";
  const problems: string[] = [];

  const unavailable = await reserveOrderStock(db, draft.items);
  // The customer already paid, so keep the order and let an admin solve it.
  if (unavailable && !isPaid) throw outOfStockError(unavailable);
  if (unavailable) {
    problems.push(`Paid, but not enough stock for ${unavailable.name}. Restock or refund.`);
  }

  let promoClaimed = false;
  try {
    if (draft.promoCode) {
      promoClaimed = await claimPromoCodeUsage(db, draft.promoCode);
      if (!promoClaimed && !isPaid) {
        throw new CheckoutError("This promo code has reached its usage limit or is no longer valid.");
      }
      if (!promoClaimed) {
        problems.push(`Promo code ${draft.promoCode} ran out while the customer was paying.`);
      }
    }

    const now = new Date();
    const order: Order = {
      ...draft,
      ...payment,
      orderId: generateOrderId(),
      orderStatus: unavailable ? "pending" : "confirmed",
      stockReserved: !unavailable,
      attention: problems.join(" ") || undefined,
      createdAt: now,
      updatedAt: now,
    };
    return await insertOrder(db, order);
  } catch (error) {
    if (!unavailable) await restoreOrderStock(db, draft.items);
    if (promoClaimed && draft.promoCode) await releasePromoCodeUsage(db, draft.promoCode);
    throw error;
  }
}

/** Notification and emails. A failure here must never undo a placed order. */
async function announceOrder(db: Db, order: WithId<Order>, user: User | null) {
  const customized = order.items.some((item) => item.isCustomized);
  try {
    await Notifications.create({
      type: customized ? "customized_order" : "new_order",
      title: order.attention
        ? "Paid Order Needs Attention"
        : customized
          ? "New Customized Order"
          : "New Order Placed",
      message: `Order ${order.orderId} has been placed${
        customized ? " with custom designs" : ""
      }. Total: ₹${order.total.toFixed(2)}${order.attention ? `. ${order.attention}` : ""}`,
      orderId: order._id.toString(),
      orderNumber: order.orderId,
      isRead: false,
    });
  } catch (error) {
    console.error("Notification creation error:", error);
  }

  if (!user) return;
  try {
    const settings = await db
      .collection("settings")
      .findOne({}, { projection: { storeName: 1, supportEmail: 1 } });
    const emailData = {
      orderId: order._id.toString(),
      orderNumber: order.orderId,
      customerEmail: user.email,
      customerName: user.name || "Customer",
      total: order.total,
      storeName: typeof settings?.storeName === "string" ? settings.storeName : undefined,
      supportEmail: typeof settings?.supportEmail === "string" ? settings.supportEmail : undefined,
      items: order.items.map(({ name, quantity, unitPrice, customizationFee }) => ({
        name,
        quantity,
        unitPrice,
        customizationFee,
      })),
      shippingAddress: order.shippingAddress,
      paymentMethod: order.paymentMethod,
      customizedItems: customized,
    };
    await sendOrderConfirmationEmail(emailData);
    await sendAdminOrderNotification(emailData);
  } catch (error) {
    console.error("Order email notification error:", error);
  }
}

export async function placeCodOrder(
  db: Db,
  user: WithId<User>,
  address: unknown,
  promoCode: unknown
): Promise<WithId<Order>> {
  const { draft } = await createOrderDraft(db, user._id, address, promoCode);
  const order = await saveOrder(db, draft, { paymentMethod: "cod", paymentStatus: "pending" });
  await db.collection<Cart>("carts").deleteOne({ userId: user._id });
  await announceOrder(db, order, user);
  return order;
}

/**
 * Turns a paid checkout session into an order, exactly once. Safe to call many
 * times for the same payment: later calls return the first order.
 */
export async function completePaidOrder(
  db: Db,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  userId?: ObjectId
): Promise<WithId<Order>> {
  const session = await sessions(db).findOne({ _id: razorpayOrderId });
  if (!session || (userId && !session.userId.equals(userId))) {
    throw new CheckoutError("We could not find this payment. Please contact support.");
  }
  const orders = db.collection<Order>("orders");
  const findOrder = () => orders.findOne({ razorpayOrderId });

  const existing = await findOrder();
  if (existing) return existing;

  // Ask Razorpay itself what was paid instead of trusting the browser.
  const { client } = await getRazorpay();
  let payment = await client.payments.fetch(razorpayPaymentId);
  if (
    payment.order_id !== razorpayOrderId ||
    payment.currency !== "INR" ||
    Number(payment.amount) < session.amountInPaise
  ) {
    throw new CheckoutError("This payment does not match your order. Please contact support.");
  }
  if (payment.status === "authorized") {
    payment = await client.payments.capture(razorpayPaymentId, Number(payment.amount), "INR");
  }
  if (payment.status !== "captured") {
    throw new CheckoutError("The payment is not completed yet.");
  }

  const claimed = await sessions(db).updateOne(
    {
      _id: razorpayOrderId,
      $or: [
        { status: "open" },
        { status: "processing", claimedAt: { $lt: new Date(Date.now() - CLAIM_TIMEOUT_MS) } },
      ],
    },
    { $set: { status: "processing", claimedAt: new Date() } }
  );
  if (claimed.modifiedCount === 0) {
    // The browser and the webhook arrived together. Wait for the other one.
    for (let i = 0; i < 20; i++) {
      const order = await findOrder();
      if (order) return order;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new CheckoutError("Your payment is being processed. Please check your orders soon.", 409);
  }

  let order: WithId<Order>;
  try {
    order = await saveOrder(db, session.draft, {
      paymentMethod: "razorpay",
      paymentStatus: "paid",
      razorpayOrderId,
      razorpayPaymentId,
    });
  } catch (error) {
    const saved =
      error instanceof MongoServerError && error.code === 11000 ? await findOrder() : null;
    if (saved) return saved;
    await sessions(db).updateOne({ _id: razorpayOrderId }, { $set: { status: "open" } });
    throw error;
  }

  await sessions(db).updateOne({ _id: razorpayOrderId }, { $set: { status: "done" } });
  // Keep the cart if the customer changed it after starting this payment.
  await db
    .collection<Cart>("carts")
    .deleteOne({ userId: session.userId, updatedAt: session.cartUpdatedAt });
  await announceOrder(db, order, await db.collection<User>("users").findOne({ _id: session.userId }));
  return order;
}

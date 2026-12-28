import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import {
  getEffectiveCustomizationFee,
  getEffectiveUnitPrice,
  resolveItemCustomization,
} from "@/lib/customization";
import {
  resolveCategoryForProduct,
  resolveCustomizationMode,
} from "@/lib/products";
import type {
  CartItem,
  Order,
  OrderItem,
  Product,
  ProductVariant,
  PromoCode,
  User,
} from "@/lib/types";

export const ALLOWED_PAYMENT_METHODS = ["razorpay", "cod"] as const;
export type AllowedPaymentMethod = (typeof ALLOWED_PAYMENT_METHODS)[number];

export function isAllowedPaymentMethod(
  method: unknown
): method is AllowedPaymentMethod {
  return (
    typeof method === "string" &&
    (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(method)
  );
}

export interface PricedOrderItem {
  productId: ObjectId;
  product: Product;
  matchedVariant: ProductVariant;
  name: string;
  slug: string;
  image: string;
  variant: {
    size: string;
    color: string;
    sku?: string;
    attributes?: Record<string, string>;
  };
  quantity: number;
  isCustomized: boolean;
  buyPlain?: boolean;
  customizationData?: CartItem["customizationData"];
  unitPrice: number;
  customizationFee: number;
  itemTotal: number;
}

export interface ServerOrderTotals {
  items: PricedOrderItem[];
  itemsSubtotal: number;
  customizationSubtotal: number;
  subtotal: number;
  tax: 0;
  discount: number;
  appliedPromoCode?: string;
  promoError?: string;
  postDiscountSubtotal: number;
  shipping: number;
  freeShippingThreshold?: number;
  total: number;
  amountInPaise: number;
}

export class CheckoutError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "CheckoutError";
    this.status = status;
  }
}

export function findMatchingVariant(
  product: Pick<Product, "variants">,
  variantRef?: { sku?: string; size?: string; color?: string } | null
): ProductVariant | undefined {
  if (!Array.isArray(product.variants) || product.variants.length === 0) {
    return undefined;
  }

  const refSku = variantRef?.sku?.trim();
  if (refSku) {
    const bySku = product.variants.find(
      (v) => v.sku && v.sku.trim().toUpperCase() === refSku.toUpperCase()
    );
    if (bySku) return bySku;
  }

  const refSize = (variantRef?.size ?? "").trim();
  const refColor = (variantRef?.color ?? "").trim();
  return product.variants.find(
    (v) => (v.size ?? "") === refSize && (v.color ?? "") === refColor
  );
}

interface PromoEvaluationResult {
  valid: boolean;
  discount: number;
  code?: string;
  description?: string;
  error?: string;
}

export async function evaluatePromoCode(
  db: Db,
  rawCode: string,
  orderSubtotal: number
): Promise<PromoEvaluationResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, discount: 0, error: "Invalid promo code" };
  }

  const promo = await db.collection<PromoCode>("promoCodes").findOne({
    code,
    isActive: true,
  });

  if (!promo) {
    return { valid: false, discount: 0, error: "Invalid promo code" };
  }

  const now = new Date();
  if (promo.validFrom && now < new Date(promo.validFrom)) {
    return {
      valid: false,
      discount: 0,
      error: "This promo code is not yet valid",
    };
  }
  if (promo.validUntil && now > new Date(promo.validUntil)) {
    return {
      valid: false,
      discount: 0,
      error: "This promo code has expired",
    };
  }

  const usageLimit =
    typeof promo.usageLimit === "number" && Number.isFinite(promo.usageLimit)
      ? promo.usageLimit
      : null;
  const usedCount =
    typeof promo.usedCount === "number" && Number.isFinite(promo.usedCount)
      ? promo.usedCount
      : 0;

  if (usageLimit !== null && usedCount >= usageLimit) {
    return {
      valid: false,
      discount: 0,
      error: "This promo code has reached its usage limit",
    };
  }

  const minOrderValue =
    typeof promo.minOrderValue === "number"
      ? promo.minOrderValue
      : typeof (promo as unknown as { minOrderAmount?: number }).minOrderAmount === "number"
        ? (promo as unknown as { minOrderAmount: number }).minOrderAmount
        : 0;

  if (orderSubtotal < minOrderValue) {
    return {
      valid: false,
      discount: 0,
      error: `Minimum order value of ₹${minOrderValue} required`,
    };
  }

  let discount = 0;
  if (promo.discountType === "percentage") {
    discount = (orderSubtotal * promo.discountValue) / 100;
    if (promo.maxDiscount && promo.maxDiscount > 0 && discount > promo.maxDiscount) {
      discount = promo.maxDiscount;
    }
  } else {
    discount = promo.discountValue;
  }

  if (discount > orderSubtotal) {
    discount = orderSubtotal;
  }
  discount = Number(Math.max(0, discount).toFixed(2));

  return {
    valid: true,
    discount,
    code: promo.code,
    description: promo.description,
  };
}

/**
 * Atomically checks usageLimit and increments usedCount for a promo code.
 * Returns true if claimed, false if exhausted/inactive/missing.
 */
export async function claimPromoCodeUsage(
  db: Db,
  rawCode: string
): Promise<boolean> {
  const code = rawCode.trim().toUpperCase();
  const now = new Date();
  const result = await db.collection<PromoCode>("promoCodes").findOneAndUpdate(
    {
      code,
      isActive: true,
      $and: [
        {
          $or: [
            { validFrom: { $exists: false } },
            { validFrom: null as unknown as Date },
            { validFrom: { $lte: now } },
          ],
        },
        {
          $or: [
            { validUntil: { $exists: false } },
            { validUntil: null as unknown as Date },
            { validUntil: { $gte: now } },
          ],
        },
        {
          $or: [
            { usageLimit: { $exists: false } },
            { usageLimit: null as unknown as number },
            { $expr: { $lt: [{ $ifNull: ["$usedCount", 0] }, "$usageLimit"] } },
          ],
        },
      ],
    },
    {
      $inc: { usedCount: 1 },
      $set: { updatedAt: now },
    },
    { returnDocument: "after" }
  );

  return Boolean(result);
}

/**
 * Rolls back a previously claimed promo code usage if order insertion fails.
 * Guarded so `usedCount` never goes below 0.
 */
export async function releasePromoCodeUsage(
  db: Db,
  rawCode: string
): Promise<boolean> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return false;
  const result = await db.collection<PromoCode>("promoCodes").findOneAndUpdate(
    {
      code,
      usedCount: { $gt: 0 },
    },
    {
      $inc: { usedCount: -1 },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after" }
  );
  return Boolean(result);
}

interface RazorpayPayment {
  id: string;
  order_id: string | null;
  status: string;
  amount: number | string;
  currency: string;
}

export type RazorpayLike = {
  payments: {
    fetch: (paymentId: string) => Promise<RazorpayPayment>;
    capture: (paymentId: string, amount: number, currency: string) => Promise<RazorpayPayment>;
  };
  orders: {
    create: (params: {
      amount: number;
      currency: string;
      receipt: string;
    }) => Promise<{ id: string; amount: number | string; currency: string }>;
  };
};

export type RazorpayFactory = (config: {
  key_id: string;
  key_secret: string;
}) => RazorpayLike;

let customRazorpayFactory: RazorpayFactory | null = null;

/**
 * Dependency injection hook for API integration tests.
 */
export function setRazorpayClientFactory(factory: RazorpayFactory | null) {
  customRazorpayFactory = factory;
}

export function getRazorpayClientFactory(): RazorpayFactory | null {
  return customRazorpayFactory;
}

/**
 * Recomputes authoritative GST-inclusive checkout totals strictly from MongoDB.
 * Ignores any client-sent unitPrice, customizationFee, discount, shippingCost, or amount.
 */
export async function calculateServerOrderTotals(
  db: Db,
  cartItems: CartItem[],
  promoCode?: string | null
): Promise<ServerOrderTotals> {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new CheckoutError("Cart is empty", 400);
  }

  const productsCollection = db.collection<Product>("products");
  const pricedItems: PricedOrderItem[] = [];
  let itemsSubtotal = 0;
  let customizationSubtotal = 0;

  for (const item of cartItems) {
    const productId =
      item.productId instanceof ObjectId
        ? item.productId
        : new ObjectId(String(item.productId));

    const product = await productsCollection.findOne({ _id: productId });
    if (!product) {
      throw new CheckoutError(`Product not found: ${productId.toString()}`, 400);
    }

    const matchedVariant = findMatchingVariant(product, item.variant);
    if (!matchedVariant) {
      const label = item.variant?.sku || `${item.variant?.size ?? ""} - ${item.variant?.color ?? ""}`;
      throw new CheckoutError(`Variant not found for ${product.name}: ${label}`, 400);
    }

    const qty = Math.max(1, Math.floor(Number(item.quantity) || 0));
    const categoryDoc = await resolveCategoryForProduct(db, {
      categoryId: product.categoryId,
      category: product.category,
    });
    const resolvedMode = resolveCustomizationMode(product, categoryDoc);

    const { isCustomized, buyPlain, customizationData } = resolveItemCustomization(
      resolvedMode,
      item
    );

    const unitPrice = getEffectiveUnitPrice(product.basePrice, matchedVariant);
    const rawCustomPrice =
      typeof product.customizationPrice === "number" &&
      Number.isFinite(product.customizationPrice)
        ? product.customizationPrice
        : (categoryDoc?.defaultCustomizationPrice ?? 0);

    const customizationFee = isCustomized
      ? getEffectiveCustomizationFee(resolvedMode, rawCustomPrice, false)
      : 0;

    const itemTotal = Number(((unitPrice + customizationFee) * qty).toFixed(2));
    itemsSubtotal += unitPrice * qty;
    customizationSubtotal += customizationFee * qty;

    pricedItems.push({
      productId,
      product,
      matchedVariant,
      name: product.name,
      slug: product.slug,
      image: product.images?.[0] || item.image || "/placeholder.svg",
      variant: {
        size: matchedVariant.size || item.variant?.size || "",
        color: matchedVariant.color || item.variant?.color || "",
        sku: matchedVariant.sku || item.variant?.sku || undefined,
        attributes: matchedVariant.attributes || item.variant?.attributes || undefined,
      },
      quantity: qty,
      isCustomized,
      buyPlain,
      customizationData,
      unitPrice,
      customizationFee,
      itemTotal,
    });
  }

  itemsSubtotal = Number(itemsSubtotal.toFixed(2));
  customizationSubtotal = Number(customizationSubtotal.toFixed(2));
  const subtotal = Number((itemsSubtotal + customizationSubtotal).toFixed(2));

  let discount = 0;
  let appliedPromoCode: string | undefined;
  let promoError: string | undefined;

  if (typeof promoCode === "string" && promoCode.trim().length > 0) {
    const promoResult = await evaluatePromoCode(db, promoCode, subtotal);
    if (promoResult.valid) {
      discount = promoResult.discount;
      appliedPromoCode = promoResult.code;
    } else {
      promoError = promoResult.error;
    }
  }

  const postDiscountSubtotal = Number(Math.max(0, subtotal - discount).toFixed(2));

  const settings = await db.collection("settings").findOne({});
  const baseShipping =
    settings?.shippingCost !== undefined && Number.isFinite(Number(settings.shippingCost))
      ? Math.max(0, Number(settings.shippingCost))
      : 0;
  const freeShippingThreshold =
    settings?.freeShippingThreshold !== undefined &&
    settings?.freeShippingThreshold !== null &&
    Number.isFinite(Number(settings.freeShippingThreshold))
      ? Number(settings.freeShippingThreshold)
      : undefined;

  const shipping =
    freeShippingThreshold !== undefined && postDiscountSubtotal >= freeShippingThreshold
      ? 0
      : baseShipping;

  // GST-inclusive: no extra tax is ever added on top of listed INR prices.
  const total = Number((postDiscountSubtotal + shipping).toFixed(2));

  return {
    items: pricedItems,
    itemsSubtotal,
    customizationSubtotal,
    subtotal,
    tax: 0,
    discount,
    appliedPromoCode,
    promoError,
    postDiscountSubtotal,
    shipping,
    freeShippingThreshold,
    total,
    amountInPaise: Math.round(total * 100),
  };
}

/** Checks an HMAC-SHA256 hex signature in constant time. */
export function verifyHmacSignature(content: string, signature: string, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(content).digest("hex"));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/** Verifies the signature that Razorpay checkout gives to the browser. */
export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret = process.env.RAZORPAY_KEY_SECRET || ""
): boolean {
  return verifyHmacSignature(`${orderId}|${paymentId}`, signature, secret);
}

export type StockItem = Pick<OrderItem, "productId" | "name" | "variant" | "quantity">;

/** Older variants have no SKU, and may not store an empty size or color at all. */
function buildVariantMatch(variant: StockItem["variant"]) {
  if (variant?.sku?.trim()) return { sku: variant.sku };
  return {
    size: variant?.size || { $in: ["", null] },
    color: variant?.color || { $in: ["", null] },
  };
}

function changeStock(db: Db, item: StockItem, change: number) {
  const match = {
    ...buildVariantMatch(item.variant),
    ...(change < 0 && { stock: { $gte: -change } }),
  };
  return db.collection("products").updateOne(
    { _id: new ObjectId(String(item.productId)), variants: { $elemMatch: match } },
    { $inc: { "variants.$.stock": change }, $set: { updatedAt: new Date() } }
  );
}

/**
 * Takes stock for a whole order, or for none of it. Each step checks and lowers
 * the stock in one database operation, so two customers can never buy the same
 * last item. Returns the first item without enough stock, or null on success.
 */
export async function reserveOrderStock(
  db: Db,
  items: StockItem[]
): Promise<StockItem | null> {
  const reserved: StockItem[] = [];
  try {
    for (const item of items) {
      const result = await changeStock(db, item, -item.quantity);
      if (result.modifiedCount === 0) {
        await restoreOrderStock(db, reserved);
        return item;
      }
      reserved.push(item);
    }
    return null;
  } catch (error) {
    await restoreOrderStock(db, reserved);
    throw error;
  }
}

export async function restoreOrderStock(db: Db, items: StockItem[]): Promise<void> {
  for (const item of items) {
    await changeStock(db, item, item.quantity);
  }
}

/**
 * Whether cancelling this order must put its items back in stock. Older orders
 * have no `stockReserved` field; for them the status tells.
 */
export function holdsStock(order: Pick<Order, "orderStatus" | "stockReserved">): boolean {
  if (order.orderStatus === "cancelled" || order.orderStatus === "delivered") return false;
  return order.stockReserved ?? order.orderStatus !== "pending";
}

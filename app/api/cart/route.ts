import { type NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { verifyToken } from "@/lib/auth";
import { containsDataUrl, getEffectiveCustomizationFee, getEffectiveUnitPrice } from "@/lib/customization";
import { resolveCategoryForProduct, resolveCustomizationMode } from "@/lib/products";
import type { Cart, CartItem, Product } from "@/lib/types";
import { ObjectId } from "mongodb";

function getAuthenticatedUserId(request: NextRequest): ObjectId | null {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded?.userId || !ObjectId.isValid(decoded.userId)) return null;
  return new ObjectId(decoded.userId);
}

export async function GET(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDatabase();
    const cart = await db.collection<Cart>("carts").findOne({ userId });

    if (!cart || !cart.items || cart.items.length === 0) {
      return NextResponse.json({ cart: { items: [] } });
    }

    // Populate product details
    const productsCollection = db.collection("products");
    const enrichedItems = await Promise.all(
      cart.items.map(async (item) => {
        const product = await productsCollection.findOne({
          _id: item.productId,
        });
        return {
          productId: item.productId.toString(),
          name: product?.name || "Unknown Product",
          slug: product?.slug || "",
          image: product?.images?.[0] || "/placeholder.svg",
          variant: item.variant,
          quantity: item.quantity,
          isCustomized: item.isCustomized,
          customDesignUrl: item.customDesignId
            ? `/uploads/designs/${item.customDesignId}`
            : undefined,
          customizationData: item.customizationData || undefined,
          unitPrice: item.unitPrice,
          customizationFee: item.customizationFee,
        };
      })
    );

    return NextResponse.json({ cart: { items: enrichedItems } });
  } catch (error) {
    console.error("Cart fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      productId,
      variant,
      quantity,
      isCustomized,
      buyPlain,
      customDesignId,
      tempDesigns,
      customizationData,
    } = body;

    if (
      containsDataUrl(customizationData) ||
      containsDataUrl(tempDesigns) ||
      containsDataUrl(body.customDesigns)
    ) {
      return NextResponse.json(
        {
          error:
            "Base64 data URLs are not allowed in cart customization. Please upload the file first.",
        },
        { status: 400 }
      );
    }

    if (!productId || !ObjectId.isValid(String(productId))) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const qty = Math.max(1, Number.isFinite(Number(quantity)) ? Math.floor(Number(quantity)) : 1);

    const db = await getDatabase();
    const cartsCollection = db.collection<Cart>("carts");
    const productsCollection = db.collection<Product>("products");

    const productObjectId = new ObjectId(String(productId));

    // Fetch product details to include in cart item and compute authoritative pricing
    const product = await productsCollection.findOne({ _id: productObjectId });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const categoryDoc = await resolveCategoryForProduct(db, {
      categoryId: product.categoryId,
      category: product.category,
    });
    const resolvedMode = resolveCustomizationMode(product, categoryDoc);

    const matchedVariant = Array.isArray(product.variants)
      ? product.variants.find((v) =>
          variant?.sku
            ? v.sku === variant.sku
            : v.size === (variant?.size || "") && v.color === (variant?.color || "")
        )
      : undefined;

    const effectiveBuyPlain = Boolean(buyPlain || customizationData?.buyPlain);
    const effectiveIsCustomized = Boolean(isCustomized && !effectiveBuyPlain && resolvedMode !== "none");
    const computedUnitPrice = getEffectiveUnitPrice(product.basePrice, matchedVariant);
    const computedCustomizationFee = effectiveIsCustomized
      ? getEffectiveCustomizationFee(resolvedMode, product.customizationPrice, false)
      : 0;

    const normalizedVariant = {
      size: variant?.size || matchedVariant?.size || "",
      color: variant?.color || matchedVariant?.color || "",
      sku: variant?.sku || matchedVariant?.sku || undefined,
      attributes: variant?.attributes || matchedVariant?.attributes || undefined,
    };

    const newItem: CartItem = {
      productId: productObjectId,
      name: product.name,
      slug: product.slug,
      image: product.images?.[0] || "/placeholder.svg",
      variant: normalizedVariant,
      quantity: qty,
      isCustomized: effectiveIsCustomized,
      buyPlain: effectiveBuyPlain || undefined,
      customDesignId: customDesignId && ObjectId.isValid(String(customDesignId))
        ? new ObjectId(String(customDesignId))
        : undefined,
      tempDesigns: tempDesigns || undefined,
      customizationData: customizationData || undefined,
      unitPrice: computedUnitPrice,
      customizationFee: computedCustomizationFee,
    };

    const existingCart = await cartsCollection.findOne({ userId });

    if (existingCart) {
      const existingItemIndex = existingCart.items.findIndex((item) => {
        const sameProduct = item.productId.toString() === productObjectId.toString();
        const sameVariant = normalizedVariant.sku
          ? item.variant.sku === normalizedVariant.sku
          : item.variant.size === normalizedVariant.size &&
            item.variant.color === normalizedVariant.color;
        return sameProduct && sameVariant && item.isCustomized === effectiveIsCustomized;
      });

      if (existingItemIndex > -1 && !effectiveIsCustomized) {
        await cartsCollection.updateOne(
          { userId },
          {
            $inc: { [`items.${existingItemIndex}.quantity`]: qty },
            $set: { updatedAt: new Date() },
          }
        );
      } else {
        await cartsCollection.updateOne(
          { userId },
          {
            $push: { items: newItem },
            $set: { updatedAt: new Date() },
          }
        );
      }
    } else {
      await cartsCollection.insertOne({
        userId,
        items: [newItem],
        updatedAt: new Date(),
      });
    }

    return NextResponse.json({ message: "Item added to cart", success: true });
  } catch (error) {
    console.error("Cart add error:", error);
    return NextResponse.json(
      { error: "Failed to add item to cart" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { itemIndex, quantity } = body;

    const db = await getDatabase();

    if (quantity <= 0) {
      await db.collection<Cart>("carts").updateOne(
        { userId },
        {
          $unset: { [`items.${itemIndex}`]: 1 },
          $set: { updatedAt: new Date() },
        }
      );
      await db
        .collection<Cart>("carts")
        .updateOne(
          { userId },
          { $pull: { items: null as unknown as CartItem } }
        );
    } else {
      await db.collection<Cart>("carts").updateOne(
        { userId },
        {
          $set: {
            [`items.${itemIndex}.quantity`]: quantity,
            updatedAt: new Date(),
          },
        }
      );
    }

    return NextResponse.json({ message: "Cart updated" });
  } catch (error) {
    console.error("Cart update error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const itemIndex = searchParams.get("itemIndex");

    const db = await getDatabase();
    const cartsCollection = db.collection<Cart>("carts");

    if (itemIndex !== null) {
      const cart = await cartsCollection.findOne({ userId });
      if (cart) {
        const newItems = cart.items.filter(
          (_, i) => i !== Number.parseInt(itemIndex)
        );
        await cartsCollection.updateOne(
          { userId },
          { $set: { items: newItems, updatedAt: new Date() } }
        );
      }
    } else {
      await cartsCollection.deleteOne({ userId });
    }

    return NextResponse.json({ message: "Cart updated" });
  } catch (error) {
    console.error("Cart delete error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

import { type NextRequest, NextResponse } from "next/server";
import { hasForeignArtwork } from "@/lib/artwork-url";
import { getDatabase } from "@/lib/mongodb";
import { getRequestUser } from "@/lib/auth";
import {
  containsDataUrl,
  getEffectiveCustomizationFee,
  resolveItemCustomization,
} from "@/lib/customization";
import { resolveCategoryForProduct, resolveCustomizationMode } from "@/lib/products";
import type { Cart, Product } from "@/lib/types";
import { customizationDataSchema } from "@/lib/validations";

export async function PUT(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { itemIndex, customizationData } = body;

    if (!Number.isInteger(itemIndex) || itemIndex < 0 || !customizationData) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (containsDataUrl(customizationData)) {
      return NextResponse.json(
        {
          error:
            "Base64 data URLs are not allowed in cart customization. Please upload the file first.",
        },
        { status: 400 }
      );
    }

    const parsed = customizationDataSchema.safeParse(customizationData);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid customization details" }, { status: 400 });
    }

    if (hasForeignArtwork(parsed.data, user._id)) {
      return NextResponse.json({ error: "Please upload your design again. This file does not belong to your account." }, { status: 400 });
    }

    const db = await getDatabase();
    const carts = db.collection<Cart>("carts");
    const cart = await carts.findOne({ userId: user._id });
    const item = cart?.items[itemIndex];
    const product =
      item && (await db.collection<Product>("products").findOne({ _id: item.productId }));
    if (!item || !product) {
      return NextResponse.json({ error: "Cart item not found" }, { status: 404 });
    }

    // Adding or removing artwork changes the price, so decide it again here.
    const category = await resolveCategoryForProduct(db, product);
    const mode = resolveCustomizationMode(product, category);
    const customization = resolveItemCustomization(mode, {
      isCustomized: !parsed.data.buyPlain,
      customizationData: parsed.data,
    });
    await carts.updateOne(
      { userId: user._id },
      {
        $set: {
          [`items.${itemIndex}`]: {
            ...item,
            buyPlain: undefined,
            ...customization,
            customizationFee: customization.isCustomized
              ? getEffectiveCustomizationFee(mode, product.customizationPrice, false)
              : 0,
          },
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({ message: "Customization updated successfully" });
  } catch (error) {
    console.error("Cart customization update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export interface DesignAsset {
  label: string;
  url: string;
  filename: string;
  contentType?: string;
  isMockup?: boolean;
  positionText?: string;
}

export interface OrderItemData {
  productId?: string;
  name?: string;
  productImage?: string | null;
  variant?: {
    size?: string;
    color?: string;
    sku?: string;
    attributes?: Record<string, string>;
  };
  quantity: number;
  isCustomized?: boolean;
  buyPlain?: boolean;
  unitPrice?: number;
  customizationFee?: number;
  itemTotal?: number;
  customizationNotes?: string;
  customizationData?: {
    mode?: string;
    placement?: string;
    notes?: string;
    uploads?: Array<{
      url: string;
      filename?: string;
      contentType?: string;
    }>;
    viewDesigns?: Record<
      string,
      {
        viewId?: string;
        url?: string;
        filename?: string;
        contentType?: string;
        customPosition?: {
          x?: number;
          y?: number;
          width?: number;
          height?: number;
          scale?: number;
          rotation?: number;
        };
      }
    >;
  };
  viewDesigns?: Record<
    string,
    {
      fileUrl?: string;
      fileName?: string;
      customPosition?: {
        x?: number;
        y?: number;
        width?: number;
        height?: number;
        rotation?: number;
      };
    }
  >;
  customDesign?: {
    fileUrl?: string;
    fileName?: string;
  };
  customDesigns?: {
    front?: { fileUrl?: string; fileName?: string };
    back?: { fileUrl?: string; fileName?: string };
    wraparound?: { fileUrl?: string; fileName?: string };
    preview?: { fileUrl?: string; fileName?: string };
    notes?: string;
  };
}

export interface OrderData {
  _id: string;
  orderId: string;
  userId?: string;
  items: OrderItemData[];
  shippingAddress?: {
    type?: string;
    house?: string;
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  paymentMethod?: string;
  paymentStatus?: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  manualPaymentDetails?: {
    transactionId?: string;
    screenshotUrl?: string;
    method?: "upi" | "qr";
  };
  orderStatus?: string;
  attention?: string;
  tracking?: {
    courierName?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    updatedAt?: string;
  };
  subtotal?: number;
  shipping?: number;
  discount?: number;
  promoCode?: string;
  total?: number;
  createdAt: string;
  updatedAt?: string;
  user?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export function extractItemAssets(item: OrderItemData): DesignAsset[] {
  const assets: DesignAsset[] = [];

  // 1. New ticket #21/#22 format: customizationData.uploads (original high-res artwork / PDF)
  if (Array.isArray(item.customizationData?.uploads)) {
    item.customizationData.uploads.forEach((upload, idx) => {
      if (!upload?.url) return;
      assets.push({
        label:
          item.customizationData!.uploads!.length > 1
            ? `Original Artwork ${idx + 1}`
            : "Original Artwork",
        url: upload.url,
        filename: upload.filename || `artwork-${idx + 1}`,
        contentType: upload.contentType,
      });
    });
  }

  // 2. New format: customizationData.viewDesigns (live preview placements)
  if (item.customizationData?.viewDesigns) {
    Object.entries(item.customizationData.viewDesigns).forEach(([key, vd]) => {
      if (!vd?.url) return;
      const pos = vd.customPosition;
      const posText = pos
        ? [
            pos.width ? `${Math.round(pos.width)}% × ${Math.round(pos.height ?? pos.width)}%` : "",
            pos.scale ? `Scale ${Number(pos.scale).toFixed(2)}×` : "",
            pos.rotation ? `${Math.round(pos.rotation)}°` : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
      assets.push({
        label: `View: ${vd.viewId || key}`,
        url: vd.url,
        filename: vd.filename || `view-${key}.png`,
        contentType: vd.contentType,
        isMockup: true,
        positionText: posText || undefined,
      });
    });
  }

  // 3. Legacy numbered viewDesigns
  if (item.viewDesigns && Object.keys(item.viewDesigns).length > 0) {
    Object.entries(item.viewDesigns).forEach(([idx, vd]) => {
      if (!vd?.fileUrl) return;
      const pos = vd.customPosition;
      const posText =
        pos && pos.width && pos.height
          ? `${Math.round(pos.width)}% × ${Math.round(pos.height)}%${pos.rotation ? ` · ${Math.round(pos.rotation)}°` : ""}`
          : "";
      assets.push({
        label: `View ${Number.parseInt(idx, 10) + 1}`,
        url: vd.fileUrl,
        filename: vd.fileName || `view-${idx}.png`,
        positionText: posText || undefined,
      });
    });
  }

  // 4. Legacy customDesigns (front / back / wraparound / preview)
  if (item.customDesigns) {
    const map: Array<["front" | "back" | "wraparound" | "preview", string, boolean]> = [
      ["front", "Front Design", false],
      ["back", "Back Design", false],
      ["wraparound", "Wraparound Design", false],
      ["preview", "Mockup Preview", true],
    ];
    for (const [key, label, isMockup] of map) {
      const entry = item.customDesigns[key];
      if (entry?.fileUrl) {
        assets.push({
          label,
          url: entry.fileUrl,
          filename: entry.fileName || `${key}.png`,
          isMockup,
        });
      }
    }
  }

  // 5. Legacy single customDesign
  if (item.customDesign?.fileUrl) {
    assets.push({
      label: "Custom Design",
      url: item.customDesign.fileUrl,
      filename: item.customDesign.fileName || "custom-design.png",
    });
  }

  return assets;
}

export function getItemNotes(item: OrderItemData): string {
  return (
    item.customizationData?.notes ||
    item.customizationNotes ||
    item.customDesigns?.notes ||
    ""
  ).trim();
}

export function getVariantEntries(item: OrderItemData): Array<[string, string]> {
  if (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) {
    return Object.entries(item.variant.attributes).filter(([, v]) => Boolean(v));
  }
  const entries: Array<[string, string]> = [];
  if (item.variant?.size) entries.push(["Size", item.variant.size]);
  if (item.variant?.color) entries.push(["Color", item.variant.color]);
  return entries;
}

export function formatPaymentMethod(method?: string): string {
  switch (method) {
    case "razorpay":
      return "Razorpay (Online)";
    case "cod":
      return "Cash on Delivery";
    case "manual_upi":
      return "Legacy Manual UPI";
    case "manual_qr":
      return "Legacy Manual QR";
    default:
      return method || "—";
  }
}

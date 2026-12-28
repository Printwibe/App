"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Printer,
  Loader2,
  Package,
  User,
  CreditCard,
  MapPin,
  FileText,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Palette,
  Info,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/storefront";
import { isPdfUpload } from "@/lib/customization";

const statusColors: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  confirmed: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
  shipped: "bg-purple-50 text-purple-800 border-purple-200",
  delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
  cancelled: "bg-red-50 text-red-700 border-red-200",
};

const paymentStatusColors: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  failed: "bg-red-50 text-red-700 border-red-200",
};

interface DesignAsset {
  label: string;
  url: string;
  filename: string;
  contentType?: string;
  isMockup?: boolean;
  positionText?: string;
}

interface OrderItemData {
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

interface OrderData {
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

function extractItemAssets(item: OrderItemData): DesignAsset[] {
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

function getItemNotes(item: OrderItemData): string {
  return (
    item.customizationData?.notes ||
    item.customizationNotes ||
    item.customDesigns?.notes ||
    ""
  ).trim();
}

function getVariantEntries(item: OrderItemData): Array<[string, string]> {
  if (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) {
    return Object.entries(item.variant.attributes).filter(([, v]) => Boolean(v));
  }
  const entries: Array<[string, string]> = [];
  if (item.variant?.size) entries.push(["Size", item.variant.size]);
  if (item.variant?.color) entries.push(["Color", item.variant.color]);
  return entries;
}

function formatPaymentMethod(method?: string): string {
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

export default function OrderPrintSheetPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params.orderId as string;

  const [order, setOrder] = useState<OrderData | null>(null);
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [isSavingTracking, setIsSavingTracking] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchOrder = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(orderId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          setOrder(data.order);
          setStatus(data.order.orderStatus || "pending");
          setPaymentStatus(data.order.paymentStatus || "pending");
          setCourierName(data.order.tracking?.courierName || "");
          setTrackingNumber(data.order.tracking?.trackingNumber || "");
          setTrackingUrl(data.order.tracking?.trackingUrl || "");
          return;
        }
      }
      setOrder(null);
    } catch (err) {
      console.error("Failed to fetch order:", err);
      setOrder(null);
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void fetchOrder();
  }, [fetchOrder]);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3000);
  };

  const handleStatusUpdate = async () => {
    if (!order) return;
    setIsSavingStatus(true);
    try {
      const payload: Record<string, string> = { status };
      if (status === "delivered") payload.paymentStatus = "paid";

      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showToast("error", data?.error || "Failed to update order status.");
        setStatus(order.orderStatus || "pending");
        return;
      }
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: status,
              ...(status !== "pending" ? { attention: undefined } : {}),
              ...(status === "delivered" ? { paymentStatus: "paid" } : {}),
            }
          : prev
      );
      if (status === "delivered") setPaymentStatus("paid");
      showToast("success", "Order status updated.");
    } catch {
      showToast("error", "Error updating order status.");
    } finally {
      setIsSavingStatus(false);
    }
  };

  const handlePaymentUpdate = async () => {
    if (!order) return;
    setIsSavingPayment(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus }),
      });
      if (!res.ok) {
        showToast("error", "Failed to update payment status.");
        setPaymentStatus(order.paymentStatus || "pending");
        return;
      }
      setOrder((prev) => (prev ? { ...prev, paymentStatus } : prev));
      showToast("success", "Payment status updated.");
    } catch {
      showToast("error", "Error updating payment status.");
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleTrackingUpdate = async () => {
    if (!order) return;
    const trimmedUrl = trackingUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      showToast("error", "Tracking URL must start with http:// or https://");
      return;
    }
    setIsSavingTracking(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracking: {
            courierName: courierName.trim(),
            trackingNumber: trackingNumber.trim(),
            trackingUrl: trimmedUrl,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "Failed to save tracking details.");
        return;
      }
      setOrder((prev) =>
        prev ? { ...prev, tracking: data.order?.tracking } : prev
      );
      setCourierName(data.order?.tracking?.courierName || "");
      setTrackingNumber(data.order?.tracking?.trackingNumber || "");
      setTrackingUrl(data.order?.tracking?.trackingUrl || "");
      showToast("success", "Tracking details saved.");
    } catch {
      showToast("error", "Error saving tracking details.");
    } finally {
      setIsSavingTracking(false);
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-[#e2e8f0] bg-white p-8 text-center">
        <Package className="mb-3 h-12 w-12 text-[#94a3b8]" />
        <h2 className="text-xl font-bold text-[#0f2744]">Order Not Found</h2>
        <p className="mt-1 text-sm text-[#64748b]">
          We couldn&apos;t find order <span className="font-mono">{orderId}</span>.
        </p>
        <Button
          onClick={() => router.push("/v1/admin/orders")}
          className="mt-5 bg-[#0f2744] text-white hover:bg-[#1e3a5f]"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Orders
        </Button>
      </div>
    );
  }

  const isLegacyManual =
    order.paymentMethod === "manual_upi" || order.paymentMethod === "manual_qr";

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Top Action Bar (hidden on print) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => router.push("/v1/admin/orders")}
            className="h-9 w-9 border-[#e2e8f0] bg-white text-[#0f2744]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-[#0f2744] tabular-nums">
                Order {order.orderId}
              </h2>
              <Badge
                variant="outline"
                className={`capitalize text-[11px] font-semibold ${
                  statusColors[order.orderStatus || "pending"] || statusColors.pending
                }`}
              >
                {order.orderStatus || "pending"}
              </Badge>
            </div>
            <p className="text-xs text-[#64748b] tabular-nums">
              Placed {formatDate(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {feedback.text}
            </div>
          )}
          <Button
            asChild
            variant="outline"
            size="sm"
            className="border-[#e2e8f0] bg-white text-[#0f2744]"
          >
            <a
              href={`/api/v1/admin/orders/${encodeURIComponent(order.orderId)}/invoice`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FileText className="mr-1.5 h-4 w-4" />
              Invoice
            </a>
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="bg-[#0369a1] font-semibold text-white hover:bg-[#075985]"
          >
            <Printer className="mr-1.5 h-4 w-4" />
            Print Sheet
          </Button>
        </div>
      </div>

      {order.attention && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-semibold">This order needs your attention</p>
          <p className="mt-1">{order.attention}</p>
        </div>
      )}

      {/* Print-only Sheet Header */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-[#0f2744] pb-3">
        <div>
          <h1 className="text-xl font-bold text-[#0f2744]">
            PrintWibe — Workshop Print Sheet
          </h1>
          <p className="text-xs text-[#475569]">
            Order #{order.orderId} · Placed {formatDate(order.createdAt)}
          </p>
        </div>
        <div className="text-right text-xs text-[#475569]">
          <p className="font-semibold text-[#0f2744] uppercase">
            Status: {order.orderStatus || "pending"}
          </p>
          <p className="tabular-nums">
            Total: {formatInr(order.total || 0)} ({formatPaymentMethod(order.paymentMethod)})
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:block print:space-y-4">
        {/* Main Print-Sheet Column */}
        <div className="space-y-5 lg:col-span-8">
          {(order.items || []).map((item, idx) => {
            const assets = extractItemAssets(item);
            const notes = getItemNotes(item);
            const variantEntries = getVariantEntries(item);
            const placement = item.customizationData?.placement;

            return (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-sm print:shadow-none print:break-inside-avoid"
              >
                {/* Item Header */}
                <div className="flex flex-col gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {item.productImage ? (
                      <img
                        src={item.productImage}
                        alt={item.name || "Product"}
                        className="h-16 w-16 shrink-0 rounded-lg border border-[#e2e8f0] bg-white object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#94a3b8]">
                        <Package className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#0f2744]">
                          {item.name || "Product"}
                        </h3>
                        {item.isCustomized && !item.buyPlain && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369a1]">
                            <Palette className="h-3 w-3" />
                            Custom Print
                          </span>
                        )}
                        {item.buyPlain && (
                          <span className="rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                            Plain (No Print)
                          </span>
                        )}
                      </div>

                      {/* Variant Attributes & SKU */}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {variantEntries.map(([k, v]) => (
                          <span
                            key={k}
                            className="inline-flex items-center rounded-md border border-[#e2e8f0] bg-white px-2 py-0.5 text-xs text-[#0f172a]"
                          >
                            <span className="mr-1 capitalize text-[#64748b]">{k}:</span>
                            <span className="font-semibold">{v}</span>
                          </span>
                        ))}
                        {item.variant?.sku && (
                          <span className="inline-flex items-center rounded-md border border-[#cbd5e1] bg-[#f1f5f9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0f2744]">
                            SKU: {item.variant.sku}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-sm font-bold text-[#0f2744] tabular-nums">
                      Qty: {item.quantity}
                    </div>
                    <div className="text-sm font-semibold text-[#0369a1] tabular-nums">
                      {formatInr(item.itemTotal ?? (item.unitPrice || 0) * item.quantity)}
                    </div>
                    {(item.customizationFee || 0) > 0 && (
                      <div className="text-[11px] text-[#64748b] tabular-nums">
                        incl. {formatInr(item.customizationFee!)} custom fee
                      </div>
                    )}
                  </div>
                </div>

                {/* Artwork & Printing Notes Body */}
                <div className="p-5 space-y-4">
                  {(placement || notes) && (
                    <div className="rounded-lg border border-[#bae6fd] bg-[#f0f9ff] p-3.5 text-sm text-[#0f2744] space-y-1">
                      {placement && (
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#0369a1]">
                          Placement: {placement}
                        </p>
                      )}
                      {notes && (
                        <p className="whitespace-pre-line">
                          <span className="font-semibold">Printing Notes:</span> {notes}
                        </p>
                      )}
                    </div>
                  )}

                  {assets.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {assets.map((asset, assetIdx) => {
                        const pdf = isPdfUpload({
                          contentType: asset.contentType,
                          filename: asset.filename,
                        });
                        return (
                          <div
                            key={assetIdx}
                            className="flex flex-col justify-between gap-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  asset.isMockup ? "text-[#0369a1]" : "text-[#0f2744]"
                                }`}
                              >
                                {asset.label}
                              </span>
                              <div className="flex items-center gap-1.5 print:hidden">
                                <a
                                  href={asset.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#e2e8f0] bg-white px-2 text-[11px] font-medium text-[#475569] hover:text-[#0f2744]"
                                  title="Open full size"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                                <a
                                  href={asset.url}
                                  download={asset.filename}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-7 items-center gap-1 rounded bg-[#0f2744] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1e3a5f]"
                                >
                                  <Download className="h-3 w-3" />
                                  Download
                                </a>
                              </div>
                            </div>

                            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border border-[#e2e8f0] bg-white">
                              {pdf ? (
                                <div className="flex flex-col items-center gap-2 p-4 text-center">
                                  <FileText className="h-10 w-10 text-[#0369a1]" />
                                  <p className="text-xs font-semibold text-[#0f2744]">
                                    PDF Artwork File
                                  </p>
                                  <p className="max-w-[200px] truncate text-[11px] text-[#64748b]">
                                    {asset.filename}
                                  </p>
                                </div>
                              ) : (
                                <img
                                  src={asset.url}
                                  alt={asset.filename}
                                  className="h-full w-full object-contain"
                                />
                              )}
                            </div>

                            <div className="text-[11px] text-[#64748b] space-y-0.5">
                              <p className="truncate font-medium text-[#334155]">
                                {asset.filename}
                              </p>
                              {asset.positionText && (
                                <p className="tabular-nums">Placement: {asset.positionText}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : item.isCustomized && !item.buyPlain ? (
                    <p className="text-xs text-[#64748b]">
                      No downloadable design files attached to this line item.
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}

          {/* Order Totals */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm print:shadow-none">
            <h3 className="mb-3 text-sm font-bold text-[#0f2744]">
              Order Summary (GST-inclusive)
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#475569]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#0f172a]">
                  {formatInr(order.subtotal ?? 0)}
                </span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Shipping</span>
                <span className="tabular-nums font-medium text-[#0f172a]">
                  {(order.shipping ?? 0) === 0 ? "Free" : formatInr(order.shipping ?? 0)}
                </span>
              </div>
              {(order.discount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Discount{order.promoCode ? ` (${order.promoCode})` : ""}
                  </span>
                  <span className="tabular-nums font-semibold">
                    −{formatInr(order.discount ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#e2e8f0] pt-2.5 text-base font-bold text-[#0f2744]">
                <span>Total</span>
                <span className="tabular-nums">{formatInr(order.total ?? 0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Controls, Customer, Address, Payment */}
        <div className="space-y-5 lg:col-span-4 print:grid print:grid-cols-2 print:gap-4 print:space-y-0">
          {/* Status Controls (hidden on print) */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm space-y-4 print:hidden">
            <h3 className="text-sm font-bold text-[#0f2744]">Update Fulfillment</h3>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#475569]">
                Order Status
              </label>
              <div className="flex gap-2">
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="flex-1 border-[#e2e8f0] bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="processing">Processing</SelectItem>
                    <SelectItem value="shipped">Shipped</SelectItem>
                    <SelectItem value="delivered">Delivered</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  disabled={isSavingStatus || status === order.orderStatus}
                  onClick={() => void handleStatusUpdate()}
                  className="bg-[#0f2744] text-white hover:bg-[#1e3a5f]"
                >
                  {isSavingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Save"
                  )}
                </Button>
              </div>
            </div>

            {!isLegacyManual && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#475569]">
                  Payment Status
                </label>
                <div className="flex gap-2">
                  <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                    <SelectTrigger className="flex-1 border-[#e2e8f0] bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    disabled={isSavingPayment || paymentStatus === order.paymentStatus}
                    onClick={() => void handlePaymentUpdate()}
                    className="bg-[#0f2744] text-white hover:bg-[#1e3a5f]"
                  >
                    {isSavingPayment ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Save"
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Shipping & Tracking */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm space-y-3 print:shadow-none">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0f2744]">
              <Truck className="h-4 w-4 text-[#0369a1]" />
              Shipping &amp; Tracking
            </div>

            <div className="space-y-3 print:hidden">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">
                  Courier Name
                </label>
                <Input
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="e.g. Delhivery, Blue Dart, DTDC"
                  className="border-[#e2e8f0] bg-white text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">
                  Tracking / AWB Number
                </label>
                <Input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g. 1234567890"
                  className="border-[#e2e8f0] bg-white font-mono text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">
                  Tracking URL
                </label>
                <Input
                  type="url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="https://..."
                  className="border-[#e2e8f0] bg-white text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                {order.tracking?.trackingUrl &&
                /^https?:\/\//i.test(order.tracking.trackingUrl) ? (
                  <a
                    href={order.tracking.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0369a1] hover:underline"
                  >
                    Open tracking link
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-[11px] text-[#64748b]">Optional</span>
                )}
                <Button
                  size="sm"
                  disabled={isSavingTracking}
                  onClick={() => void handleTrackingUpdate()}
                  className="bg-[#0f2744] text-white hover:bg-[#1e3a5f]"
                >
                  {isSavingTracking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Save Tracking"
                  )}
                </Button>
              </div>
            </div>

            <div className="hidden print:block space-y-1 text-sm text-[#334155]">
              {order.tracking?.courierName ||
              order.tracking?.trackingNumber ||
              order.tracking?.trackingUrl ? (
                <>
                  {order.tracking.courierName && (
                    <p>Courier: {order.tracking.courierName}</p>
                  )}
                  {order.tracking.trackingNumber && (
                    <p className="font-mono">
                      AWB: {order.tracking.trackingNumber}
                    </p>
                  )}
                  {order.tracking.trackingUrl && (
                    <p className="text-xs break-all">
                      {order.tracking.trackingUrl}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#64748b]">No tracking added.</p>
              )}
            </div>
          </div>

          {/* Customer */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm print:shadow-none">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0f2744]">
              <User className="h-4 w-4 text-[#0369a1]" />
              Customer
            </div>
            <div className="space-y-1 text-sm text-[#334155]">
              <p className="font-semibold text-[#0f172a]">
                {order.user?.name || "Customer"}
              </p>
              {order.user?.email && <p className="text-xs">{order.user.email}</p>}
              {order.user?.phone && (
                <p className="text-xs tabular-nums">{order.user.phone}</p>
              )}
            </div>
          </div>

          {/* Shipping Address */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm print:shadow-none">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0f2744]">
              <MapPin className="h-4 w-4 text-[#0369a1]" />
              Shipping Address
            </div>
            {order.shippingAddress ? (
              <div className="space-y-0.5 text-sm text-[#334155]">
                <p>
                  {order.shippingAddress.house}
                  {order.shippingAddress.street
                    ? `, ${order.shippingAddress.street}`
                    : ""}
                </p>
                <p>
                  {[
                    order.shippingAddress.city,
                    order.shippingAddress.state,
                    order.shippingAddress.postalCode,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p>{order.shippingAddress.country || "India"}</p>
              </div>
            ) : (
              <p className="text-xs text-[#64748b]">No shipping address recorded.</p>
            )}
          </div>

          {/* Payment Details (including read-only Legacy manual_upi / manual_qr) */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm print:shadow-none">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0f2744]">
                <CreditCard className="h-4 w-4 text-[#0369a1]" />
                Payment
              </div>
              <Badge
                variant="outline"
                className={`capitalize text-[11px] font-semibold ${
                  paymentStatusColors[order.paymentStatus || "pending"] ||
                  paymentStatusColors.pending
                }`}
              >
                {order.paymentStatus || "pending"}
              </Badge>
            </div>

            <div className="space-y-2 text-sm text-[#334155]">
              <p>
                Method:{" "}
                <span className="font-semibold text-[#0f172a]">
                  {formatPaymentMethod(order.paymentMethod)}
                </span>
              </p>
              {order.razorpayPaymentId && (
                <p className="text-xs font-mono text-[#475569] break-all">
                  Payment ID: {order.razorpayPaymentId}
                </p>
              )}
              {order.razorpayOrderId && (
                <p className="text-xs font-mono text-[#475569] break-all">
                  Razorpay Order: {order.razorpayOrderId}
                </p>
              )}

              {isLegacyManual && (
                <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                  <div className="flex items-start gap-1.5">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p className="font-semibold">
                      Historical manual payment record (read-only)
                    </p>
                  </div>
                  {order.manualPaymentDetails?.transactionId && (
                    <p className="font-mono break-all">
                      Txn ID: {order.manualPaymentDetails.transactionId}
                    </p>
                  )}
                  {order.manualPaymentDetails?.screenshotUrl && (
                    <a
                      href={order.manualPaymentDetails.screenshotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#0369a1] underline print:hidden"
                    >
                      View payment screenshot
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CreditCard,
  FileDown,
  Loader2,
  MapPin,
  Package,
  Truck,
  ExternalLink,
  XCircle,
} from "lucide-react";
import { formatInr } from "@/lib/storefront";
import { useToast } from "@/hooks/use-toast";
import {
  formatPaymentMethodLabel,
  getOrderStatusStyle,
  getPaymentStatusStyle,
} from "@/components/storefront/indian-states";

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { toast } = useToast();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = async () => {
    try {
      const res = await fetch(`/api/user/orders/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setOrder(await res.json());
      } else {
        setOrder(null);
      }
    } catch (err) {
      console.error("Failed to fetch order detail:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
  }, [id]);

  const handleCancelOrder = async () => {
    if (!confirm("Are you sure you want to cancel this order?")) return;
    setCancelling(true);
    try {
      const res = await fetch(
        `/api/user/orders/${encodeURIComponent(id)}/cancel`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast({
          title: "Cannot cancel order",
          description: data.error || "Please try again.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Order cancelled",
        description: "Your order has been cancelled and stock restored.",
      });
      await loadOrder();
    } catch {
      toast({
        title: "Error",
        description: "Could not cancel order.",
        variant: "destructive",
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-10 text-center">
        <p className="text-base font-semibold text-[#0f2744]">Order not found</p>
        <Link
          href="/profile/orders"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Orders
        </Link>
      </div>
    );
  }

  const canCancel =
    order.orderStatus === "pending" || order.orderStatus === "confirmed";
  const isLegacyManual =
    order.paymentMethod === "manual_upi" || order.paymentMethod === "manual_qr";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/profile/orders"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Orders
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/user/orders/${encodeURIComponent(order.orderId)}/invoice`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
          >
            <FileDown className="h-3.5 w-3.5" />
            Download Invoice
          </a>
          {canCancel && (
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelOrder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              {cancelling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              Cancel Order
            </button>
          )}
        </div>
      </div>

      {/* Header card */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              Order Number
            </p>
            <h2 className="mt-0.5 font-mono text-xl font-bold text-[#0f2744]">
              {order.orderId}
            </h2>
            <p className="mt-1 text-xs text-[#64748b]">
              Placed on{" "}
              {order.createdAt
                ? new Date(order.createdAt).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span
              className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ${getOrderStatusStyle(order.orderStatus)}`}
            >
              Order: {order.orderStatus}
            </span>
            <span
              className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ${getPaymentStatusStyle(order.paymentStatus)}`}
            >
              Payment: {order.paymentStatus}
            </span>
          </div>
        </div>

        {/* Address & Payment */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              <MapPin className="h-3.5 w-3.5" />
              Shipping Address
            </p>
            <p className="mt-2 text-sm text-[#0f172a]">
              {order.shippingAddress?.house}, {order.shippingAddress?.street}
              <br />
              {order.shippingAddress?.city}, {order.shippingAddress?.state} -{" "}
              {order.shippingAddress?.postalCode}
              <br />
              {order.shippingAddress?.country || "India"}
            </p>
          </div>

          <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              <CreditCard className="h-3.5 w-3.5" />
              Payment Details
            </p>
            <p className="mt-2 text-sm font-medium text-[#0f172a]">
              {formatPaymentMethodLabel(order.paymentMethod)}
            </p>
            {order.razorpayPaymentId && (
              <p className="mt-1 font-mono text-xs text-[#64748b]">
                Ref: {order.razorpayPaymentId}
              </p>
            )}
            {isLegacyManual && (
              <p className="mt-2 rounded border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-xs text-[#475569]">
                Historical order placed via legacy manual UPI/QR.
                {order.manualPaymentDetails?.transactionId
                  ? ` Ref: ${order.manualPaymentDetails.transactionId}`
                  : ""}
              </p>
            )}
          </div>
        </div>

        {(order.tracking?.courierName ||
          order.tracking?.trackingNumber ||
          order.tracking?.trackingUrl) && (
          <div className="mt-4 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#0369a1]">
              <Truck className="h-3.5 w-3.5" />
              Shipping &amp; Tracking
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-[#0f172a]">
              <div className="space-y-0.5">
                {order.tracking.courierName && (
                  <p>
                    <span className="text-[#475569]">Courier: </span>
                    <span className="font-semibold">
                      {order.tracking.courierName}
                    </span>
                  </p>
                )}
                {order.tracking.trackingNumber && (
                  <p>
                    <span className="text-[#475569]">Tracking / AWB: </span>
                    <span className="font-mono font-semibold">
                      {order.tracking.trackingNumber}
                    </span>
                  </p>
                )}
              </div>
              {order.tracking.trackingUrl &&
                /^https?:\/\//i.test(order.tracking.trackingUrl) && (
                  <a
                    href={order.tracking.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#009fe3] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0284c7]"
                  >
                    Track Shipment
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
            </div>
          </div>
        )}
      </div>

      {/* Items */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-[#0f2744]">
          <Package className="h-4.5 w-4.5" />
          Order Items
        </h3>
        <div className="divide-y divide-[#e2e8f0]">
          {(order.items ?? []).map((item: any, idx: number) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#0f2744]">
                  {item.name || "Product"}
                </p>
                <p className="mt-0.5 text-xs text-[#64748b]">
                  Qty {item.quantity}
                  {item.variant?.size ? ` · Size: ${item.variant.size}` : ""}
                  {item.variant?.color ? ` · Color: ${item.variant.color}` : ""}
                  {item.variant?.sku ? ` · SKU: ${item.variant.sku}` : ""}
                </p>
                {item.isCustomized && (
                  <span className="mt-1 inline-flex rounded border border-[#bae6fd] bg-[#f0f9ff] px-2 py-0.5 text-[11px] font-semibold text-[#0369a1]">
                    Customized
                  </span>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-bold tabular-nums text-[#0f2744]">
                  {formatInr(
                    item.itemTotal ??
                      (item.unitPrice + (item.customizationFee || 0)) *
                        item.quantity
                  )}
                </p>
                <p className="text-xs tabular-nums text-[#64748b]">
                  {formatInr(item.unitPrice)} each
                  {item.customizationFee > 0
                    ? ` + ${formatInr(item.customizationFee)} print`
                    : ""}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* GST-inclusive summary */}
        <div className="mt-4 space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
          <div className="flex justify-between text-[#475569]">
            <span>Subtotal</span>
            <span className="tabular-nums text-[#0f172a]">
              {formatInr(order.subtotal || 0)}
            </span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>
                Discount {order.promoCode ? `(${order.promoCode})` : ""}
              </span>
              <span className="tabular-nums">−{formatInr(order.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[#475569]">
            <span>Shipping</span>
            <span className="tabular-nums text-[#0f172a]">
              {(order.shipping || 0) === 0 ? "Free" : formatInr(order.shipping)}
            </span>
          </div>
          <div className="flex items-baseline justify-between border-t border-[#e2e8f0] pt-3">
            <div>
              <span className="font-bold text-[#0f2744]">Total</span>
              <span className="ml-2 text-[11px] text-[#64748b]">
                GST inclusive
              </span>
            </div>
            <span className="text-xl font-bold tabular-nums text-[#0f2744]">
              {formatInr(order.total || 0)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

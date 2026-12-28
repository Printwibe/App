"use client";

import { User, CreditCard, MapPin, ExternalLink, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { OrderData } from "./order-data";
import { formatPaymentMethod } from "./order-data";

const paymentStatusColors: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  failed: "bg-red-50 text-red-700 border-red-200",
};

/** Customer, shipping address and payment details. */
export function OrderInfoCards({ order }: { order: OrderData }) {
  const isLegacyManual =
    order.paymentMethod === "manual_upi" || order.paymentMethod === "manual_qr";

  return (
    <>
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
    </>
  );
}

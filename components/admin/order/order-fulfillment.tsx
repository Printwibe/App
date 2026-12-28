"use client";

import { Loader2, ExternalLink, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrderData } from "./order-data";
import type { OrderControls } from "./use-order";

/** Order status, payment status and courier tracking. */
export function OrderFulfillment({
  order,
  controls,
}: {
  order: OrderData;
  controls: OrderControls;
}) {
  const {
    status,
    setStatus,
    paymentStatus,
    setPaymentStatus,
    courierName,
    setCourierName,
    trackingNumber,
    setTrackingNumber,
    trackingUrl,
    setTrackingUrl,
    isSavingStatus,
    isSavingPayment,
    isSavingTracking,
    handleStatusUpdate,
    handlePaymentUpdate,
    handleTrackingUpdate,
  } = controls;
  const isLegacyManual =
    order.paymentMethod === "manual_upi" || order.paymentMethod === "manual_qr";

  return (
    <>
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
    </>
  );
}

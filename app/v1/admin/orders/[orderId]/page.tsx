"use client";

import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  Loader2,
  Package,
  FileText,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/storefront";
import { useOrder } from "@/components/admin/order/use-order";
import { OrderItemCard } from "@/components/admin/order/order-item-card";
import { OrderTotals } from "@/components/admin/order/order-totals";
import { OrderFulfillment } from "@/components/admin/order/order-fulfillment";
import { OrderInfoCards } from "@/components/admin/order/order-info-cards";
import { formatPaymentMethod } from "@/components/admin/order/order-data";

const statusColors: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  confirmed: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
  shipped: "bg-purple-50 text-purple-800 border-purple-200",
  delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
  cancelled: "bg-red-50 text-red-700 border-red-200",
};

export default function OrderPrintSheetPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params.orderId as string;

  const controls = useOrder(orderId);
  const { order, isLoading, feedback } = controls;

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
          {(order.items || []).map((item, idx) => (
            <OrderItemCard key={idx} item={item} />
          ))}

          <OrderTotals order={order} />
        </div>

        {/* Right Sidebar: Controls, Customer, Address, Payment */}
        <div className="space-y-5 lg:col-span-4 print:grid print:grid-cols-2 print:gap-4 print:space-y-0">
          <OrderFulfillment order={order} controls={controls} />
          <OrderInfoCards order={order} />
        </div>
      </div>
    </div>
  );
}

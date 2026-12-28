"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileDown, Loader2, Package } from "lucide-react";
import { formatInr } from "@/lib/storefront";
import {
  formatPaymentMethodLabel,
  getOrderStatusStyle,
  getPaymentStatusStyle,
} from "@/components/storefront/indian-states";

export default function OrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const res = await fetch("/api/user/orders", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setOrders(Array.isArray(data) ? data : data.orders ?? []);
        }
      } catch (err) {
        console.error("Failed to fetch orders:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white px-6 py-14 text-center">
        <Package className="mx-auto h-10 w-10 text-[#0f2744]/35" />
        <h2 className="mt-4 text-lg font-bold text-[#0f2744]">No orders yet</h2>
        <p className="mt-1 text-sm text-[#475569]">
          When you place an order, you can track its printing and delivery status here.
        </p>
        <Link
          href="/products"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
        >
          Browse Products
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#0f2744]">
          My Orders ({orders.length})
        </h2>
      </div>

      {orders.map((order) => {
        const created = order.createdAt
          ? new Date(order.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })
          : "";

        return (
          <div
            key={order._id || order.orderId}
            className="rounded-xl border border-[#e2e8f0] bg-white p-5 transition hover:border-[#cbd5e1]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] pb-3">
              <div>
                <p className="font-mono text-sm font-bold text-[#0f2744]">
                  {order.orderId}
                </p>
                <p className="mt-0.5 text-xs text-[#64748b]">
                  Placed on {created} · {order.items?.length || 0} item(s) ·{" "}
                  {formatPaymentMethodLabel(order.paymentMethod)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${getOrderStatusStyle(order.orderStatus)}`}
                >
                  {order.orderStatus}
                </span>
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${getPaymentStatusStyle(order.paymentStatus)}`}
                >
                  {order.paymentStatus}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#64748b]">Total (GST inclusive)</p>
                <p className="text-lg font-bold tabular-nums text-[#0f2744]">
                  {formatInr(order.total || 0)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/api/user/orders/${encodeURIComponent(order.orderId)}/invoice`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Invoice
                </a>
                <Link
                  href={`/profile/orders/${encodeURIComponent(order.orderId)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2744] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1e3a5f]"
                >
                  View Details
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

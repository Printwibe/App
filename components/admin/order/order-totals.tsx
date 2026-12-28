"use client";

import { formatInr } from "@/lib/storefront";
import type { OrderData } from "./order-data";

export function OrderTotals({ order }: { order: OrderData }) {
  return (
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
  );
}

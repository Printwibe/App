"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  FileDown,
  Loader2,
  MapPin,
  Package,
} from "lucide-react";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { formatInr } from "@/lib/storefront";
import {
  formatPaymentMethodLabel,
  getOrderStatusStyle,
  getPaymentStatusStyle,
} from "@/components/storefront/indian-states";

function OrderSuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get("orderId");
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) {
      router.push("/products");
      return;
    }
    const fetchOrder = async () => {
      try {
        const res = await fetch(`/api/user/orders/${orderId}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setOrder(data);
        }
      } catch (err) {
        console.error("Failed to fetch order:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();
  }, [orderId, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-28">
        <Loader2 className="h-8 w-8 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="bg-[#f1f5f9]">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
            Order Placed Successfully
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Thank you for ordering with PrintWibe. We have received your order and will keep you updated as it moves into printing and dispatch.
          </p>

          <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] px-4 py-2 text-sm">
            <span className="text-[#475569]">Order ID:</span>
            <span className="font-mono font-bold text-[#0f2744]">
              {order?.orderId || orderId}
            </span>
          </div>

          {order && (
            <div className="mt-8 space-y-6 border-t border-[#e2e8f0] pt-6 text-left">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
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

                <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
                    <CreditCard className="h-3.5 w-3.5" />
                    Payment &amp; Status
                  </p>
                  <p className="mt-2 text-sm font-medium text-[#0f172a]">
                    {formatPaymentMethodLabel(order.paymentMethod)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${getOrderStatusStyle(order.orderStatus)}`}
                    >
                      {order.orderStatus}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${getPaymentStatusStyle(order.paymentStatus)}`}
                    >
                      Payment: {order.paymentStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="rounded-xl border border-[#e2e8f0] p-4">
                <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
                  <Package className="h-3.5 w-3.5" />
                  Items Ordered
                </p>
                <div className="divide-y divide-[#e2e8f0]">
                  {(order.items ?? []).map((item: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#0f2744]">
                          {item.name || "Product"}
                        </p>
                        <p className="text-xs text-[#64748b]">
                          Qty {item.quantity}
                          {item.variant?.sku ? ` · ${item.variant.sku}` : ""}
                          {item.isCustomized ? " · Customized" : ""}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums text-[#0f2744]">
                        {formatInr(
                          item.itemTotal ??
                            (item.unitPrice + (item.customizationFee || 0)) *
                              item.quantity
                        )}
                      </p>
                    </div>
                  ))}
                </div>

                {/* GST-inclusive totals */}
                <div className="mt-3 space-y-1.5 border-t border-[#e2e8f0] pt-3 text-sm">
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
                      <span className="tabular-nums">
                        −{formatInr(order.discount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#475569]">
                    <span>Shipping</span>
                    <span className="tabular-nums text-[#0f172a]">
                      {(order.shipping || 0) === 0
                        ? "Free"
                        : formatInr(order.shipping)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#e2e8f0] pt-2">
                    <div>
                      <span className="font-bold text-[#0f2744]">Total</span>
                      <span className="ml-2 text-[11px] text-[#64748b]">
                        GST inclusive
                      </span>
                    </div>
                    <span className="text-lg font-bold tabular-nums text-[#0f2744]">
                      {formatInr(order.total || 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href={`/profile/orders/${encodeURIComponent(order?.orderId || orderId || "")}`}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
            >
              Track Order
              <ArrowRight className="h-4 w-4" />
            </Link>
            {order?.orderId && (
              <a
                href={`/api/user/orders/${encodeURIComponent(order.orderId)}/invoice`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
              >
                <FileDown className="h-4 w-4" />
                View Invoice
              </a>
            )}
            <Link
              href="/products"
              className="inline-flex items-center justify-center rounded-lg border border-[#e2e8f0] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <StorefrontShell>
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-28">
            <Loader2 className="h-8 w-8 animate-spin text-[#009fe3]" />
          </div>
        }
      >
        <OrderSuccessContent />
      </Suspense>
    </StorefrontShell>
  );
}

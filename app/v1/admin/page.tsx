"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  Inbox,
  AlertTriangle,
  Package,
  Plus,
  Store,
  FolderKanban,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/storefront";

interface OverviewCounts {
  newOrders: number;
  pendingBulkInquiries: number;
  lowStockVariants: number;
  activeProducts: number;
}

interface RecentOrder {
  _id: string;
  orderId: string;
  total: number;
  orderStatus: string;
  createdAt: string;
  user?: {
    name?: string;
    email?: string;
  } | null;
}

interface RecentInquiry {
  _id: string;
  name: string;
  companyName?: string;
  phone: string;
  productName?: string;
  categoryName?: string;
  quantity: number;
  status: string;
  createdAt: string;
}

const orderStatusColors: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  confirmed: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
  shipped: "bg-purple-50 text-purple-800 border-purple-200",
  delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
  cancelled: "bg-rose-50 text-rose-800 border-rose-200",
};

const inquiryStatusColors: Record<string, string> = {
  new: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  contacted: "bg-amber-50 text-amber-800 border-amber-200",
  quoted: "bg-indigo-50 text-indigo-800 border-indigo-200",
  closed: "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]",
};

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMs / 3600000);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function AdminDashboardPage() {
  const [counts, setCounts] = useState<OverviewCounts>({
    newOrders: 0,
    pendingBulkInquiries: 0,
    lowStockVariants: 0,
    activeProducts: 0,
  });
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentInquiries, setRecentInquiries] = useState<RecentInquiry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadOverview = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/v1/admin/overview");
        if (!res.ok) throw new Error("Failed to load overview");
        const data = await res.json();
        setCounts(
          data.counts || {
            newOrders: 0,
            pendingBulkInquiries: 0,
            lowStockVariants: 0,
            activeProducts: 0,
          }
        );
        setLowStockThreshold(
          typeof data.lowStockThreshold === "number" ? data.lowStockThreshold : 5
        );
        setRecentOrders(data.recentOrders || []);
        setRecentInquiries(data.recentInquiries || []);
      } catch (err) {
        console.error(err);
        setError("Could not load dashboard stats. Please refresh the page.");
      } finally {
        setIsLoading(false);
      }
    };
    loadOverview();
  }, []);

  const kpiCards = [
    {
      label: "New Orders",
      value: counts.newOrders,
      hint: "Awaiting confirmation",
      href: "/v1/admin/orders?status=pending",
      icon: ShoppingCart,
      accent: counts.newOrders > 0 ? "text-[#0369a1] bg-[#e0f2fe]" : "text-[#0f2744] bg-[#f1f5f9]",
    },
    {
      label: "Pending Bulk Inquiries",
      value: counts.pendingBulkInquiries,
      hint: "New quote requests",
      href: "/v1/admin/inquiries",
      icon: Inbox,
      accent:
        counts.pendingBulkInquiries > 0
          ? "text-[#0369a1] bg-[#e0f2fe]"
          : "text-[#0f2744] bg-[#f1f5f9]",
    },
    {
      label: "Low-Stock Variants",
      value: counts.lowStockVariants,
      hint: `Stock at or below ${lowStockThreshold}`,
      href: "/v1/admin/products",
      icon: AlertTriangle,
      accent:
        counts.lowStockVariants > 0
          ? "text-amber-700 bg-amber-50"
          : "text-[#0f2744] bg-[#f1f5f9]",
    },
    {
      label: "Active Products",
      value: counts.activeProducts,
      hint: "Live on storefront",
      href: "/v1/admin/products",
      icon: Package,
      accent: "text-[#0f2744] bg-[#f1f5f9]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Shortcuts */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Live snapshot of orders, bulk quote inquiries, and inventory.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            asChild
            className="bg-[#009fe3] hover:bg-[#0284c7] text-white font-medium"
          >
            <Link href="/v1/admin/products/new">
              <Plus className="h-4 w-4 mr-1.5" />
              Add Product
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="border-[#e2e8f0] bg-white text-[#0f2744] hover:bg-[#f1f5f9]"
          >
            <Link href="/v1/admin/categories">
              <FolderKanban className="h-4 w-4 mr-1.5" />
              New Category
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="border-[#e2e8f0] bg-white text-[#0f2744] hover:bg-[#f1f5f9]"
          >
            <Link href="/v1/admin/storefront">
              <Store className="h-4 w-4 mr-1.5" />
              Edit Storefront
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="group rounded-xl border border-[#e2e8f0] bg-white p-5 transition-colors hover:border-[#009fe3]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  {card.label}
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-[#0f2744] tabular-nums">
                  {isLoading ? "—" : card.value}
                </p>
                <p className="mt-1 text-xs text-[#64748b]">{card.hint}</p>
              </div>
              <div className={`rounded-lg p-2.5 ${card.accent}`}>
                <card.icon className="h-5 w-5" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#e2e8f0]">
            <h2 className="text-base font-semibold text-[#0f2744]">
              Recent Orders
            </h2>
            <Link
              href="/v1/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0369a1] hover:text-[#0f2744]"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#009fe3]" />
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="py-12 text-center">
              <ShoppingCart className="mx-auto h-9 w-9 text-[#cbd5e1] mb-2" />
              <p className="text-sm font-medium text-[#475569]">No orders yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <tr>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Order
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Customer
                    </th>
                    <th className="py-2.5 px-4 text-right text-xs font-semibold text-[#475569]">
                      Total
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {recentOrders.map((order) => (
                    <tr
                      key={order._id}
                      className="hover:bg-[#f8fafc] transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Link
                          href={`/v1/admin/orders/${order.orderId}`}
                          className="font-semibold text-[#0369a1] hover:underline tabular-nums"
                        >
                          {order.orderId}
                        </Link>
                        <div className="text-xs text-[#64748b] tabular-nums">
                          {formatTimeAgo(order.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0f172a] truncate max-w-[160px]">
                          {order.user?.name || "Customer"}
                        </div>
                        <div className="text-xs text-[#64748b] truncate max-w-[160px]">
                          {order.user?.email || "—"}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#0f2744] tabular-nums">
                        {formatInr(order.total || 0)}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] font-medium ${
                            orderStatusColors[order.orderStatus] ||
                            "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]"
                          }`}
                        >
                          {order.orderStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Bulk Inquiries */}
        <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#e2e8f0]">
            <h2 className="text-base font-semibold text-[#0f2744]">
              Recent Bulk Inquiries
            </h2>
            <Link
              href="/v1/admin/inquiries"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0369a1] hover:text-[#0f2744]"
            >
              View inbox <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#009fe3]" />
            </div>
          ) : recentInquiries.length === 0 ? (
            <div className="py-12 text-center">
              <Inbox className="mx-auto h-9 w-9 text-[#cbd5e1] mb-2" />
              <p className="text-sm font-medium text-[#475569]">
                No bulk inquiries yet
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <tr>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Buyer
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Item
                    </th>
                    <th className="py-2.5 px-4 text-right text-xs font-semibold text-[#475569]">
                      Qty
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {recentInquiries.map((inq) => (
                    <tr
                      key={inq._id}
                      className="hover:bg-[#f8fafc] transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Link
                          href="/v1/admin/inquiries"
                          className="font-semibold text-[#0369a1] hover:underline"
                        >
                          {inq.name}
                        </Link>
                        <div className="text-xs text-[#64748b] tabular-nums">
                          {inq.companyName || formatTimeAgo(inq.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#334155] truncate max-w-[160px]">
                        {inq.productName || inq.categoryName || "Custom Bulk Order"}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#0f2744] tabular-nums">
                        {inq.quantity}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] font-medium ${
                            inquiryStatusColors[inq.status] ||
                            "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]"
                          }`}
                        >
                          {inq.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  Package,
  TrendingUp,
  Clock,
  CheckCircle2,
  Loader2,
  Eye,
  Palette,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/storefront";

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

function formatPaymentMethod(method?: string): string {
  switch (method) {
    case "razorpay":
      return "Razorpay";
    case "cod":
      return "Cash on Delivery";
    case "manual_upi":
      return "Legacy UPI";
    case "manual_qr":
      return "Legacy QR";
    default:
      return method || "—";
  }
}

interface OrderData {
  _id: string;
  orderId: string;
  total: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  items: Array<{
    productId: string;
    quantity: number;
    isCustomized: boolean;
  }>;
  createdAt: string;
  user?: {
    name?: string;
    email?: string;
  };
}

interface OrderStats {
  totalOrders: number;
  totalRevenue: number;
  pendingOrders: number;
  deliveredOrders: number;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [stats, setStats] = useState<OrderStats>({
    totalOrders: 0,
    totalRevenue: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (paymentFilter !== "all") params.append("paymentStatus", paymentFilter);

      const url = params.toString()
        ? `/api/v1/admin/orders?${params.toString()}`
        : "/api/v1/admin/orders";

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setOrders(data.orders || []);
        if (data.stats) {
          setStats({
            totalOrders: data.stats.totalOrders || 0,
            totalRevenue: data.stats.totalRevenue || 0,
            pendingOrders: data.stats.pendingOrders || 0,
            deliveredOrders: data.stats.deliveredOrders || 0,
          });
        }
      }
    } catch (error) {
      console.error("Failed to fetch orders:", error);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, paymentFilter]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const filteredOrders = orders.filter((order) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      (order.orderId || "").toLowerCase().includes(query) ||
      (order.user?.name || "").toLowerCase().includes(query) ||
      (order.user?.email || "").toLowerCase().includes(query)
    );
  });

  const statsData = [
    {
      label: "Total Orders",
      value: stats.totalOrders,
      icon: Package,
      accent: "bg-[#e0f2fe] text-[#0369a1]",
    },
    {
      label: "Total Revenue",
      value: formatInr(stats.totalRevenue),
      icon: TrendingUp,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Pending Orders",
      value: stats.pendingOrders,
      icon: Clock,
      accent: "bg-amber-50 text-amber-700",
    },
    {
      label: "Delivered",
      value: stats.deliveredOrders,
      icon: CheckCircle2,
      accent: "bg-[#f1f5f9] text-[#0f2744]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          Orders
        </h2>
        <p className="mt-1 text-sm text-[#475569]">
          Track fulfillment, inspect customer artwork, and open printable order sheets.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statsData.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                {stat.label}
              </span>
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.accent}`}
              >
                <stat.icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#0f2744] tabular-nums">
              {isLoading ? "—" : stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
          <Input
            placeholder="Search by order ID, customer name, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border-[#e2e8f0] bg-white pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px] border-[#e2e8f0] bg-white">
              <SelectValue placeholder="Order Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
              <SelectItem value="shipped">Shipped</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-[150px] border-[#e2e8f0] bg-white">
              <SelectValue placeholder="Payment" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Payments</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-[#e2e8f0] px-5 py-3.5">
          <h3 className="text-sm font-bold text-[#0f2744] tabular-nums">
            Orders ({filteredOrders.length})
          </h3>
          {(searchQuery || statusFilter !== "all" || paymentFilter !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-[#0369a1]"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
                setPaymentFilter("all");
              }}
            >
              Reset filters
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-14 text-center">
            <Package className="mx-auto mb-3 h-10 w-10 text-[#94a3b8]" />
            <p className="text-sm font-semibold text-[#0f2744]">No orders found</p>
            <p className="mt-1 text-xs text-[#64748b]">
              {searchQuery
                ? "Try a different order ID, name, or email."
                : "New customer orders will appear here."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                <tr>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Order
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Customer
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Items
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Total
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Status
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Payment
                  </th>
                  <th className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {filteredOrders.map((order) => {
                  const hasCustomDesign = (order.items || []).some(
                    (item) => item.isCustomized
                  );
                  const totalItems = (order.items || []).reduce(
                    (sum, item) => sum + (item.quantity || 0),
                    0
                  );
                  const isLegacyManual =
                    order.paymentMethod === "manual_upi" ||
                    order.paymentMethod === "manual_qr";

                  return (
                    <tr
                      key={order._id}
                      className="transition-colors hover:bg-[#f8fafc]"
                    >
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/v1/admin/orders/${order.orderId}`}
                            className="font-semibold text-[#0f2744] hover:text-[#0369a1] tabular-nums"
                          >
                            {order.orderId}
                          </Link>
                          {hasCustomDesign && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-semibold text-[#0369a1]">
                              <Palette className="h-3 w-3" />
                              Custom
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748b] tabular-nums">
                          {formatDate(order.createdAt)}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-[#0f172a]">
                          {order.user?.name || "Customer"}
                        </div>
                        <div className="max-w-[200px] truncate text-xs text-[#64748b]">
                          {order.user?.email || "—"}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-[#334155] tabular-nums">
                        {totalItems} {totalItems === 1 ? "item" : "items"}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-[#0f2744] tabular-nums">
                          {formatInr(order.total || 0)}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#64748b]">
                          <span>{formatPaymentMethod(order.paymentMethod)}</span>
                          {isLegacyManual && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Read-only
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] font-semibold ${
                            statusColors[order.orderStatus] || statusColors.pending
                          }`}
                        >
                          {order.orderStatus || "pending"}
                        </Badge>
                      </td>

                      <td className="px-5 py-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] font-semibold ${
                            paymentStatusColors[order.paymentStatus] ||
                            paymentStatusColors.pending
                          }`}
                        >
                          {order.paymentStatus || "pending"}
                        </Badge>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-8 border-[#e2e8f0] text-xs font-semibold text-[#0f2744] hover:bg-[#e0f2fe] hover:text-[#0369a1]"
                        >
                          <Link href={`/v1/admin/orders/${order.orderId}`}>
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            Print Sheet
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Package,
  CreditCard,
  Loader2,
  MapPin,
  User,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { formatInr } from "@/lib/storefront";

interface CustomerDetails {
  _id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: "active" | "inactive";
  role: string;
  createdAt: string;
  addresses?: Array<{
    house?: string;
    street: string;
    city: string;
    state: string;
    postalCode?: string;
    zipCode?: string;
    country: string;
    isDefault?: boolean;
  }>;
}

interface Order {
  _id: string;
  orderId: string;
  items: Array<{
    name: string;
    quantity: number;
    itemTotal: number;
  }>;
  total: number;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string;
}

const orderStatusBadge = (status: string) => {
  const map: Record<string, string> = {
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    confirmed: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
    processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
    shipped: "bg-purple-50 text-purple-800 border-purple-200",
    delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
    cancelled: "bg-rose-50 text-rose-800 border-rose-200",
  };
  return map[status?.toLowerCase()] || "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]";
};

const paymentStatusBadge = (status: string) => {
  const map: Record<string, string> = {
    paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    failed: "bg-rose-50 text-rose-800 border-rose-200",
  };
  return map[status?.toLowerCase()] || "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]";
};

export default function CustomerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const customerId = params.id as string;

  const [customer, setCustomer] = useState<CustomerDetails | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);

  useEffect(() => {
    if (!customerId) return;
    const loadCustomer = async () => {
      try {
        const res = await fetch(`/api/v1/admin/users/${customerId}`);
        if (res.ok) {
          const data = await res.json();
          setCustomer(data.user);
        }
      } finally {
        setIsLoading(false);
      }
    };
    const loadOrders = async () => {
      try {
        const res = await fetch(`/api/v1/admin/orders?userId=${customerId}`);
        if (res.ok) {
          const data = await res.json();
          setOrders(data.orders || []);
        }
      } finally {
        setOrdersLoading(false);
      }
    };
    loadCustomer();
    loadOrders();
  }, [customerId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="space-y-4">
        <Button
          variant="outline"
          className="border-[#e2e8f0]"
          onClick={() => router.back()}
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back
        </Button>
        <div className="rounded-xl border border-[#e2e8f0] bg-white py-12 text-center text-sm text-[#64748b]">
          Customer not found.
        </div>
      </div>
    );
  }

  const isActive = customer.status === "active" || !customer.status;
  const totalOrders = orders.length;
  const totalSpent = orders.reduce((sum, o) => sum + (o.total || 0), 0);
  const avgOrder = totalOrders > 0 ? totalSpent / totalOrders : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="border-[#e2e8f0]"
            onClick={() => router.push("/v1/admin/customers")}
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Customers
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
              {customer.name || "Unnamed Customer"}
            </h1>
            <p className="text-xs text-[#64748b]">Customer profile & order history</p>
          </div>
        </div>
        <Badge
          variant="outline"
          className={
            isActive
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]"
          }
        >
          {isActive ? "Active" : "Inactive"}
        </Badge>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Total Orders", value: String(totalOrders), icon: Package },
          { label: "Total Spent", value: formatInr(totalSpent), icon: CreditCard },
          { label: "Avg Order Value", value: formatInr(avgOrder), icon: CreditCard },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#e2e8f0] bg-white p-5 flex items-start justify-between"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                {stat.label}
              </p>
              <p className="mt-2 text-2xl font-bold text-[#0f2744] tabular-nums">
                {stat.value}
              </p>
            </div>
            <div className="rounded-lg bg-[#f1f5f9] p-2 text-[#0f2744]">
              <stat.icon className="h-4 w-4" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Card */}
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0f2744]">Details</h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <User className="h-4 w-4 text-[#64748b] mt-0.5" />
              <div>
                <p className="text-xs text-[#64748b]">Name</p>
                <p className="font-medium text-[#0f172a]">{customer.name || "Unnamed Customer"}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="h-4 w-4 text-[#64748b] mt-0.5" />
              <div>
                <p className="text-xs text-[#64748b]">Email</p>
                <a
                  href={`mailto:${customer.email}`}
                  className="font-medium text-[#0369a1] hover:underline"
                >
                  {customer.email}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="h-4 w-4 text-[#64748b] mt-0.5" />
              <div>
                <p className="text-xs text-[#64748b]">Phone</p>
                <p className="font-medium text-[#0f172a] tabular-nums">
                  {customer.phone || "Not provided"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Calendar className="h-4 w-4 text-[#64748b] mt-0.5" />
              <div>
                <p className="text-xs text-[#64748b]">Customer Since</p>
                <p className="font-medium text-[#0f172a] tabular-nums">
                  {formatDate(customer.createdAt)}
                </p>
              </div>
            </div>
            {customer.addresses && customer.addresses.length > 0 && (
              <div className="flex items-start gap-2.5 pt-2 border-t border-[#e2e8f0]">
                <MapPin className="h-4 w-4 text-[#64748b] mt-0.5" />
                <div className="text-xs text-[#475569]">
                  {(() => {
                    const addr =
                      customer.addresses.find((a) => a.isDefault) ||
                      customer.addresses[0];
                    return (
                      <>
                        <p className="font-medium text-[#0f172a]">
                          Default Address
                        </p>
                        <p className="mt-0.5">
                          {addr.house ? `${addr.house}, ` : ""}
                          {addr.street}
                        </p>
                        <p>
                          {addr.city}, {addr.state}{" "}
                          {addr.postalCode || addr.zipCode || ""}
                        </p>
                        <p>{addr.country}</p>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Order History */}
        <section className="lg:col-span-2 rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#e2e8f0]">
            <h2 className="text-base font-semibold text-[#0f2744]">
              Order History ({orders.length})
            </h2>
          </div>

          {ordersLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#009fe3]" />
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center">
              <Package className="h-9 w-9 text-[#cbd5e1] mx-auto mb-2" />
              <p className="text-sm text-[#64748b]">No orders yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <tr>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Order #
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Date
                    </th>
                    <th className="py-2.5 px-4 text-right text-xs font-semibold text-[#475569]">
                      Total
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Status
                    </th>
                    <th className="py-2.5 px-4 text-left text-xs font-semibold text-[#475569]">
                      Payment
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {orders.map((order) => (
                    <tr key={order._id} className="hover:bg-[#f8fafc]">
                      <td className="py-3 px-4">
                        <Link
                          href={`/v1/admin/orders/${order.orderId}`}
                          className="font-semibold text-[#0369a1] hover:underline tabular-nums"
                        >
                          {order.orderId}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-[#475569] tabular-nums">
                        {formatDate(order.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#0f2744] tabular-nums">
                        {formatInr(order.total)}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] ${orderStatusBadge(
                            order.orderStatus
                          )}`}
                        >
                          {order.orderStatus}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] ${paymentStatusBadge(
                            order.paymentStatus
                          )}`}
                        >
                          {order.paymentStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

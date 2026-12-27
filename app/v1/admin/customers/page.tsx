"use client";

import { useState, useEffect } from "react";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Eye, UserCheck, UserX, Loader2, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";

interface Customer {
  _id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: "active" | "inactive";
  role: string;
  createdAt: string;
}

export default function CustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<{
    id: string;
    name: string;
    action: "activate" | "deactivate";
  } | null>(null);

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      setIsLoading(true);
      const response = await fetch("/api/v1/admin/users?limit=100");
      if (!response.ok) throw new Error("Failed to fetch customers");
      const data = await response.json();
      setCustomers(data.users || []);
    } catch (error) {
      console.error("Error fetching customers:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredCustomers = customers.filter((customer) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (customer.name || "").toLowerCase().includes(q) ||
      (customer.email || "").toLowerCase().includes(q) ||
      (customer.phone || "").toLowerCase().includes(q);
    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "active" &&
        (customer.status === "active" || !customer.status)) ||
      (filterStatus === "inactive" && customer.status === "inactive");
    return matchesSearch && matchesStatus;
  });

  const handleStatusChange = async (
    userId: string,
    newStatus: "active" | "inactive"
  ) => {
    try {
      setActionLoading(userId);
      const response = await fetch(`/api/v1/admin/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) throw new Error("Failed to update user status");

      setCustomers((prev) =>
        prev.map((customer) =>
          customer._id === userId ? { ...customer, status: newStatus } : customer
        )
      );
      setDialogOpen(false);
      setSelectedUser(null);
    } catch (error) {
      console.error("Error updating user status:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const openConfirmDialog = (
    userId: string,
    name: string,
    action: "activate" | "deactivate"
  ) => {
    setSelectedUser({ id: userId, name, action });
    setDialogOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          Customers
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          View customer profiles, order history, and account status.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-white border-[#e2e8f0]"
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-40 bg-white border-[#e2e8f0]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Customers</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
        <div className="sm:ml-auto text-xs font-medium text-[#64748b] tabular-nums">
          {filteredCustomers.length} customer(s)
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
              <tr>
                <th className="text-left py-3 px-4 text-xs font-semibold text-[#475569]">
                  Customer
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-[#475569]">
                  Email
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-[#475569]">
                  Phone
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-[#475569]">
                  Joined
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-[#475569]">
                  Status
                </th>
                <th className="text-right py-3 px-4 text-xs font-semibold text-[#475569]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <Users className="h-9 w-9 text-[#cbd5e1] mx-auto mb-2" />
                    <p className="text-sm text-[#64748b]">No customers found</p>
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => {
                  const isActive =
                    customer.status === "active" || !customer.status;
                  const displayName =
                    customer.name || customer.email || "Unnamed Customer";
                  return (
                    <tr
                      key={customer._id}
                      className="hover:bg-[#f8fafc] transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-[#0f2744]">
                        {customer.name || "Unnamed Customer"}
                      </td>
                      <td className="py-3 px-4 text-[#475569]">
                        {customer.email || "—"}
                      </td>
                      <td className="py-3 px-4 text-[#475569] tabular-nums">
                        {customer.phone || "—"}
                      </td>
                      <td className="py-3 px-4 text-[#475569] tabular-nums">
                        {formatDate(customer.createdAt)}
                      </td>
                      <td className="py-3 px-4">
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
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-[#0369a1] hover:bg-[#e0f2fe]"
                            onClick={() =>
                              router.push(`/v1/admin/customers/${customer._id}`)
                            }
                            aria-label={`View ${displayName}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {isActive ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-rose-600 hover:bg-rose-50"
                              onClick={() =>
                                openConfirmDialog(
                                  customer._id,
                                  displayName,
                                  "deactivate"
                                )
                              }
                              disabled={actionLoading === customer._id}
                              aria-label={`Deactivate ${displayName}`}
                            >
                              {actionLoading === customer._id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <UserX className="h-4 w-4" />
                              )}
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-emerald-600 hover:bg-emerald-50"
                              onClick={() =>
                                openConfirmDialog(
                                  customer._id,
                                  displayName,
                                  "activate"
                                )
                              }
                              disabled={actionLoading === customer._id}
                              aria-label={`Activate ${displayName}`}
                            >
                              {actionLoading === customer._id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <AlertDialogContent className="border-[#e2e8f0]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#0f2744]">
              {selectedUser?.action === "activate" ? "Activate" : "Deactivate"}{" "}
              Customer
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to {selectedUser?.action}{" "}
              <strong>{selectedUser?.name}</strong>?
              {selectedUser?.action === "deactivate" && (
                <span className="block mt-2 text-rose-600">
                  This will prevent them from logging in and placing orders.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#e2e8f0]">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#0f2744] hover:bg-[#1e3a5f] text-white"
              onClick={() => {
                if (selectedUser) {
                  handleStatusChange(
                    selectedUser.id,
                    selectedUser.action === "activate" ? "active" : "inactive"
                  );
                }
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

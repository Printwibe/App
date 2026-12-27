"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Edit, Trash2, Tag, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/storefront";

interface PromoCode {
  _id: string;
  code: string;
  description: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  validFrom: string;
  validUntil: string;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
}

export default function PromoCodesPage() {
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<PromoCode | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    code: "",
    description: "",
    discountType: "percentage" as "percentage" | "fixed",
    discountValue: 10,
    minOrderValue: 0,
    maxDiscount: 0,
    validFrom: "",
    validUntil: "",
    usageLimit: 100,
    isActive: true,
  });

  useEffect(() => {
    fetchPromoCodes();
  }, []);

  const fetchPromoCodes = async () => {
    try {
      const res = await fetch("/api/v1/admin/promo-codes");
      if (res.ok) {
        const data = await res.json();
        setPromoCodes(data);
      }
    } catch (err) {
      console.error("Failed to fetch promo codes:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const url = editingCode
        ? `/api/v1/admin/promo-codes/${editingCode._id}`
        : "/api/v1/admin/promo-codes";
      const method = editingCode ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        await fetchPromoCodes();
        setIsDialogOpen(false);
        resetForm();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to save promo code");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this promo code?"))
      return;

    try {
      const res = await fetch(`/api/v1/admin/promo-codes/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchPromoCodes();
      }
    } catch (err) {
      console.error("Failed to delete promo code:", err);
    }
  };

  const handleEdit = (code: PromoCode) => {
    setEditingCode(code);
    setError(null);
    setFormData({
      code: code.code,
      description: code.description,
      discountType: code.discountType,
      discountValue: code.discountValue,
      minOrderValue: code.minOrderValue,
      maxDiscount: code.maxDiscount || 0,
      validFrom: new Date(code.validFrom).toISOString().split("T")[0],
      validUntil: new Date(code.validUntil).toISOString().split("T")[0],
      usageLimit: code.usageLimit,
      isActive: code.isActive,
    });
    setIsDialogOpen(true);
  };

  const resetForm = () => {
    setEditingCode(null);
    setError(null);
    setFormData({
      code: "",
      description: "",
      discountType: "percentage",
      discountValue: 10,
      minOrderValue: 0,
      maxDiscount: 0,
      validFrom: "",
      validUntil: "",
      usageLimit: 100,
      isActive: true,
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            Promo Codes
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Create and manage discount codes applied at checkout.
          </p>
        </div>

        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button className="bg-[#0369a1] hover:bg-[#075985] text-white">
              <Plus className="h-4 w-4 mr-1.5" />
              Add Promo Code
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto border-[#e2e8f0]">
            <DialogHeader>
              <DialogTitle className="text-[#0f2744]">
                {editingCode ? "Edit Promo Code" : "Add New Promo Code"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Code *</Label>
                  <Input
                    className="border-[#e2e8f0] font-mono uppercase"
                    value={formData.code}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        code: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="WELCOME10"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Discount Type *</Label>
                  <select
                    className="w-full h-10 px-3 border border-[#e2e8f0] rounded-md bg-white text-sm text-[#0f172a]"
                    value={formData.discountType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        discountType: e.target.value as "percentage" | "fixed",
                      })
                    }
                    required
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[#0f172a]">Description</Label>
                <Input
                  className="border-[#e2e8f0]"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Festive sale discount"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">
                    Discount Value * (
                    {formData.discountType === "percentage" ? "%" : "₹"})
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step={formData.discountType === "percentage" ? "1" : "0.01"}
                    max={formData.discountType === "percentage" ? "100" : undefined}
                    className="border-[#e2e8f0] tabular-nums"
                    value={formData.discountValue}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        discountValue: Number(e.target.value),
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Min Order Value (₹) *</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="border-[#e2e8f0] tabular-nums"
                    value={formData.minOrderValue}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        minOrderValue: Number(e.target.value),
                      })
                    }
                    required
                  />
                </div>
              </div>

              {formData.discountType === "percentage" && (
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Max Discount (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="border-[#e2e8f0] tabular-nums"
                    value={formData.maxDiscount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        maxDiscount: Number(e.target.value),
                      })
                    }
                  />
                  <p className="text-[11px] text-[#64748b]">
                    0 means no maximum cap.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Valid From *</Label>
                  <Input
                    type="date"
                    className="border-[#e2e8f0]"
                    value={formData.validFrom}
                    onChange={(e) =>
                      setFormData({ ...formData, validFrom: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[#0f172a]">Valid Until *</Label>
                  <Input
                    type="date"
                    className="border-[#e2e8f0]"
                    value={formData.validUntil}
                    onChange={(e) =>
                      setFormData({ ...formData, validUntil: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[#0f172a]">Usage Limit *</Label>
                <Input
                  type="number"
                  min="1"
                  className="border-[#e2e8f0] tabular-nums"
                  value={formData.usageLimit}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      usageLimit: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#334155]">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) =>
                    setFormData({ ...formData, isActive: e.target.checked })
                  }
                  className="rounded border-[#cbd5e1]"
                />
                <span>Active (customers can apply this code)</span>
              </label>

              <div className="flex gap-2 justify-end pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-[#e2e8f0]"
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-[#0369a1] hover:bg-[#075985] text-white"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : editingCode ? (
                    "Update Code"
                  ) : (
                    "Add Code"
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {promoCodes.length === 0 ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-white py-16 text-center">
          <Tag className="h-12 w-12 text-[#cbd5e1] mx-auto mb-3" />
          <h3 className="text-base font-semibold text-[#0f2744]">
            No promo codes yet
          </h3>
          <p className="text-sm text-[#64748b] mt-1">
            Create your first discount code to boost conversions.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                <tr>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Code
                  </th>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Discount
                  </th>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Min Order
                  </th>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Usage
                  </th>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Valid Window
                  </th>
                  <th className="py-3 px-4 text-left text-xs font-semibold text-[#475569]">
                    Status
                  </th>
                  <th className="py-3 px-4 text-right text-xs font-semibold text-[#475569]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {promoCodes.map((code) => (
                  <tr key={code._id} className="hover:bg-[#f8fafc]">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-[#0f2744]">
                        {code.code}
                      </div>
                      {code.description && (
                        <div className="text-xs text-[#64748b] truncate max-w-[200px]">
                          {code.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#0f172a] tabular-nums">
                      {code.discountType === "percentage"
                        ? `${code.discountValue}%`
                        : formatInr(code.discountValue)}
                      {code.maxDiscount && code.maxDiscount > 0 ? (
                        <span className="block text-[11px] text-[#64748b]">
                          Max {formatInr(code.maxDiscount)}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-[#334155] tabular-nums">
                      {formatInr(code.minOrderValue)}
                    </td>
                    <td className="py-3 px-4 text-[#334155] tabular-nums">
                      {code.usedCount} / {code.usageLimit}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] tabular-nums">
                      {new Date(code.validFrom).toLocaleDateString("en-IN")} –{" "}
                      {new Date(code.validUntil).toLocaleDateString("en-IN")}
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant="outline"
                        className={
                          code.isActive
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]"
                        }
                      >
                        {code.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-[#475569] hover:text-[#0f2744]"
                          onClick={() => handleEdit(code)}
                          aria-label={`Edit ${code.code}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => handleDelete(code._id)}
                          aria-label={`Delete ${code.code}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

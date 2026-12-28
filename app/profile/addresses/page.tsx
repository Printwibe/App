"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { Loader2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { INDIAN_STATES } from "@/components/storefront/indian-states";

interface AddressItem {
  _id?: string;
  type: "home" | "work" | "other";
  house: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

const emptyForm: AddressItem = {
  type: "home",
  house: "",
  street: "",
  city: "",
  state: "Maharashtra",
  postalCode: "",
  country: "India",
  isDefault: false,
};

export default function AddressesPage() {
  const { toast } = useToast();
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressItem>(emptyForm);

  const loadAddresses = async () => {
    try {
      const res = await fetch("/api/user/addresses", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAddresses(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error("Failed to fetch addresses:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAddresses();
  }, []);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (addr: AddressItem) => {
    if (!addr._id) return;
    setEditingId(addr._id);
    setForm({
      type: addr.type || "home",
      house: addr.house || "",
      street: addr.street || "",
      city: addr.city || "",
      state: addr.state || "Maharashtra",
      postalCode: addr.postalCode || "",
      country: addr.country || "India",
      isDefault: Boolean(addr.isDefault),
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.postalCode.trim())) {
      toast({
        title: "Invalid PIN code",
        description: "Enter a valid 6-digit Indian PIN code.",
        variant: "destructive",
      });
      return;
    }

    const payload = {
      type: form.type,
      house: form.house.trim(),
      street: form.street.trim(),
      city: form.city.trim(),
      state: form.state,
      postalCode: form.postalCode.trim(),
      country: "India",
      isDefault: editingId ? form.isDefault : addresses.length === 0 ? true : form.isDefault,
    };

    setSaving(true);
    try {
      const url = editingId
        ? `/api/user/addresses/${editingId}`
        : "/api/user/addresses";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Please try again.");
      }
      await loadAddresses();
      resetForm();
      toast({ title: editingId ? "Address updated" : "Address added" });
    } catch (error) {
      toast({
        title: editingId ? "Could not update address" : "Could not save address",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (addr: AddressItem) => {
    if (!addr._id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/user/addresses/${addr._id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      await loadAddresses();
      if (editingId === addr._id) resetForm();
      toast({ title: "Address removed" });
    } catch {
      toast({
        title: "Could not remove address",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0f2744]">Saved Addresses</h2>
          <p className="text-xs text-[#64748b]">
            Manage your All-India delivery addresses for faster checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm && !editingId) {
              resetForm();
            } else {
              setEditingId(null);
              setForm(emptyForm);
              setShowForm(true);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0369a1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#075985]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Address
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6"
        >
          <h3 className="mb-4 text-sm font-bold text-[#0f2744]">
            {editingId ? "Edit Shipping Address" : "New Shipping Address"}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                Type
              </label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    type: e.target.value as AddressItem["type"],
                  }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm"
              >
                <option value="home">Home</option>
                <option value="work">Work</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                Flat / House *
              </label>
              <input
                type="text"
                required
                value={form.house}
                onChange={(e) =>
                  setForm((f) => ({ ...f, house: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                Street / Area *
              </label>
              <input
                type="text"
                required
                value={form.street}
                onChange={(e) =>
                  setForm((f) => ({ ...f, street: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                City *
              </label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) =>
                  setForm((f) => ({ ...f, city: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                State *
              </label>
              <select
                value={form.state}
                onChange={(e) =>
                  setForm((f) => ({ ...f, state: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0f2744]">
                6-Digit PIN Code *
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={form.postalCode}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    postalCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                  }))
                }
                className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="mt-4 flex w-fit items-center gap-2 text-xs font-medium text-[#475569]">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) =>
                setForm((f) => ({ ...f, isDefault: e.target.checked }))
              }
              className="h-4 w-4 rounded border-[#cbd5e1] text-[#009fe3]"
            />
            Set as default delivery address
          </label>

          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0f2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-50"
            >
              {saving ? "Saving…" : editingId ? "Update Address" : "Save Address"}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-[#e2e8f0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-white px-6 py-12 text-center">
          <MapPin className="mx-auto h-9 w-9 text-[#0f2744]/35" />
          <p className="mt-3 text-sm font-semibold text-[#0f2744]">
            No saved addresses yet
          </p>
          <p className="mt-1 text-xs text-[#64748b]">
            Add a delivery address to speed up checkout.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {addresses.map((addr, idx) => (
            <div
              key={addr._id || idx}
              className="flex flex-col justify-between rounded-xl border border-[#e2e8f0] bg-white p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded border border-[#e2e8f0] bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-semibold capitalize text-[#0f2744]">
                    {addr.type}
                  </span>
                  {addr.isDefault && (
                    <span className="text-[11px] font-semibold text-[#0369a1]">
                      Default
                    </span>
                  )}
                </div>
                <p className="mt-3 text-sm text-[#0f172a]">
                  {addr.house}, {addr.street}
                  <br />
                  {addr.city}, {addr.state} - {addr.postalCode}
                  <br />
                  {addr.country || "India"}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-4">
                {addr._id && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleEdit(addr)}
                    className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[#0369a1] hover:text-[#0f2744]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || !addr._id}
                  onClick={() => handleDelete(addr)}
                  className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[#64748b] hover:text-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { INDIAN_STATES } from "@/components/storefront/indian-states";

interface AddressItem {
  type: "home" | "work" | "other";
  house: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export default function AddressesPage() {
  const { toast } = useToast();
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AddressItem>({
    type: "home",
    house: "",
    street: "",
    city: "",
    state: "Maharashtra",
    postalCode: "",
    country: "India",
    isDefault: false,
  });

  const loadAddresses = async () => {
    try {
      const res = await fetch("/api/user/profile", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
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

  const persistAddresses = async (next: AddressItem[]) => {
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addresses: next }),
      });
      if (!res.ok) throw new Error("Save failed");
      setAddresses(next);
      return true;
    } catch {
      toast({
        title: "Could not save addresses",
        description: "Please try again.",
        variant: "destructive",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.postalCode.trim())) {
      toast({
        title: "Invalid PIN code",
        description: "Enter a valid 6-digit Indian PIN code.",
        variant: "destructive",
      });
      return;
    }
    const next = [...addresses];
    const entry: AddressItem = {
      ...form,
      postalCode: form.postalCode.trim(),
      country: "India",
      isDefault: next.length === 0 ? true : form.isDefault,
    };
    if (entry.isDefault) {
      next.forEach((a) => (a.isDefault = false));
    }
    next.push(entry);
    const ok = await persistAddresses(next);
    if (ok) {
      setShowForm(false);
      setForm({
        type: "home",
        house: "",
        street: "",
        city: "",
        state: "Maharashtra",
        postalCode: "",
        country: "India",
        isDefault: false,
      });
      toast({ title: "Address added" });
    }
  };

  const handleDelete = async (index: number) => {
    const next = addresses.filter((_, i) => i !== index);
    if (next.length > 0 && !next.some((a) => a.isDefault)) {
      next[0].isDefault = true;
    }
    const ok = await persistAddresses(next);
    if (ok) toast({ title: "Address removed" });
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
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#009fe3] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0284c7]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Address
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6"
        >
          <h3 className="mb-4 text-sm font-bold text-[#0f2744]">
            New Shipping Address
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

          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0f2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Address"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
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
              key={idx}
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
              <button
                type="button"
                disabled={saving}
                onClick={() => handleDelete(idx)}
                className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-medium text-[#64748b] hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

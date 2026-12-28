"use client";

import { MapPin } from "lucide-react";
import { INDIAN_STATES } from "../indian-states";
import type { Checkout } from "./use-checkout";

/** Shipping address, with buttons for the saved addresses. */
export function AddressSection({ checkout }: { checkout: Checkout }) {
  const { savedAddresses, address, setAddress, addressError } = checkout;

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f1f5f9] text-[#0f2744]">
          <MapPin className="h-4.5 w-4.5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[#0f2744]">
            Shipping Address (All-India)
          </h2>
          <p className="text-xs text-[#64748b]">
            We ship printed orders to PIN codes across India.
          </p>
        </div>
      </div>

      {savedAddresses.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {savedAddresses.map((saved, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setAddress(saved)}
              className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1.5 text-xs font-medium text-[#0f2744] transition hover:border-[#009fe3] hover:bg-[#f0f9ff]"
            >
              Use {saved.type}: {saved.city} ({saved.postalCode})
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
            Address Type
          </label>
          <div className="flex gap-2">
            {(["home", "work", "other"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAddress((a) => ({ ...a, type: t }))}
                className={`rounded-lg border px-4 py-1.5 text-xs font-semibold capitalize transition ${
                  address.type === t
                    ? "border-[#009fe3] bg-[#f0f9ff] text-[#0369a1]"
                    : "border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f8fafc]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="checkout-house"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            Flat / House / Building *
          </label>
          <input
            id="checkout-house"
            type="text"
            required
            value={address.house}
            onChange={(e) =>
              setAddress((a) => ({ ...a, house: e.target.value }))
            }
            placeholder="e.g. Flat 402, Shree Residency"
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="checkout-street"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            Street / Area / Landmark *
          </label>
          <input
            id="checkout-street"
            type="text"
            required
            value={address.street}
            onChange={(e) =>
              setAddress((a) => ({ ...a, street: e.target.value }))
            }
            placeholder="e.g. MG Road, Near Metro Station"
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="checkout-city"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            City / Town *
          </label>
          <input
            id="checkout-city"
            type="text"
            required
            value={address.city}
            onChange={(e) =>
              setAddress((a) => ({ ...a, city: e.target.value }))
            }
            placeholder="e.g. Pune"
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="checkout-state"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            State / Union Territory *
          </label>
          <select
            id="checkout-state"
            required
            value={address.state}
            onChange={(e) =>
              setAddress((a) => ({ ...a, state: e.target.value }))
            }
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="checkout-pin"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            6-Digit PIN Code *
          </label>
          <input
            id="checkout-pin"
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={address.postalCode}
            onChange={(e) =>
              setAddress((a) => ({
                ...a,
                postalCode: e.target.value.replace(/\D/g, "").slice(0, 6),
              }))
            }
            placeholder="e.g. 411001"
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm tabular-nums text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
            Country
          </label>
          <input
            type="text"
            value="India"
            disabled
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] px-3 text-sm text-[#475569]"
          />
        </div>
      </div>

      {addressError && (
        <p className="mt-3 text-xs font-medium text-rose-600">
          {addressError}
        </p>
      )}
    </section>
  );
}

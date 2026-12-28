"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Tag,
  X,
} from "lucide-react";
import { extractShippingConfig, formatInr } from "@/lib/storefront";
import { useToast } from "@/hooks/use-toast";
import { INDIAN_STATES } from "./indian-states";
import type { CartClientItem } from "./cart-client";

interface PaymentOptions {
  razorpay: { enabled: boolean };
  cod: { enabled: boolean };
}

interface AddressForm {
  type: "home" | "work" | "other";
  house: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on?: (
        event: string,
        handler: (response: {
          error?: { description?: string; reason?: string };
        }) => void
      ) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient() {
  const router = useRouter();
  const { toast } = useToast();

  const [items, setItems] = useState<CartClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [paymentOptions, setPaymentOptions] = useState<PaymentOptions>({
    razorpay: { enabled: true },
    cod: { enabled: true },
  });
  const [paymentMethod, setPaymentMethod] = useState<"razorpay" | "cod">(
    "razorpay"
  );

  const [shippingCost, setShippingCost] = useState(0);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<
    number | undefined
  >(undefined);

  const [savedAddresses, setSavedAddresses] = useState<AddressForm[]>([]);
  const [customerInfo, setCustomerInfo] = useState<{
    name?: string;
    email?: string;
    phone?: string;
  }>({});

  const [address, setAddress] = useState<AddressForm>({
    type: "home",
    house: "",
    street: "",
    city: "",
    state: "Maharashtra",
    postalCode: "",
    country: "India",
  });
  const [addressError, setAddressError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount: number;
  } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [applyingPromo, setApplyingPromo] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [cartRes, psRes, settingsRes, profileRes] = await Promise.all([
          fetch("/api/cart", { cache: "no-store" }),
          fetch("/api/payment-settings", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/user/profile", { cache: "no-store" }),
        ]);

        if (cartRes.status === 401) {
          setUnauthenticated(true);
          setLoading(false);
          return;
        }
        if (cartRes.ok) {
          const data = await cartRes.json();
          setItems(data.cart?.items ?? []);
        }

        if (psRes.ok) {
          const ps = await psRes.json();
          const nextOpts: PaymentOptions = {
            razorpay: { enabled: Boolean(ps?.razorpay?.enabled) },
            cod: { enabled: Boolean(ps?.cod?.enabled) },
          };
          setPaymentOptions(nextOpts);
          if (!nextOpts.razorpay.enabled && nextOpts.cod.enabled) {
            setPaymentMethod("cod");
          } else if (nextOpts.razorpay.enabled) {
            setPaymentMethod("razorpay");
          }
        }

        if (settingsRes.ok) {
          const s = await settingsRes.json();
          const cfg = extractShippingConfig(s);
          setShippingCost(cfg.shippingCost);
          setFreeShippingThreshold(cfg.freeShippingThreshold);
        }

        if (profileRes.ok) {
          const profile = await profileRes.json();
          setCustomerInfo({
            name: profile.name,
            email: profile.email,
            phone: profile.phone,
          });
          if (Array.isArray(profile.addresses) && profile.addresses.length > 0) {
            const normalized: AddressForm[] = profile.addresses.map((a: any) => ({
              type: a.type || "home",
              house: a.house || "",
              street: a.street || "",
              city: a.city || "",
              state: a.state || "Maharashtra",
              postalCode: a.postalCode || "",
              country: "India",
            }));
            setSavedAddresses(normalized);
            const defIdx = profile.addresses.findIndex((a: any) => a.isDefault);
            setAddress(normalized[defIdx >= 0 ? defIdx : 0]);
          }
        }
      } catch (err) {
        console.error("Failed to initialize checkout:", err);
      } finally {
        setLoading(false);
      }
    };
    load();

    try {
      const saved = sessionStorage.getItem("pw_promo");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.code && typeof parsed?.discount === "number") {
          setAppliedPromo(parsed);
          setPromoInput(parsed.code);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const itemsSubtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const customizationSubtotal = items.reduce(
    (sum, item) => sum + item.customizationFee * item.quantity,
    0
  );
  const subtotal = itemsSubtotal + customizationSubtotal;
  const discount = appliedPromo ? Math.min(appliedPromo.discount, subtotal) : 0;
  const postDiscountSubtotal = Math.max(0, subtotal - discount);
  const shipping =
    items.length === 0
      ? 0
      : freeShippingThreshold !== undefined &&
          postDiscountSubtotal >= freeShippingThreshold
        ? 0
        : shippingCost;
  const total = postDiscountSubtotal + shipping;

  const noPaymentMethodsEnabled =
    !paymentOptions.razorpay.enabled && !paymentOptions.cod.enabled;

  const validateAddress = (): boolean => {
    if (!address.house.trim() || !address.street.trim() || !address.city.trim()) {
      setAddressError("Please fill in flat/house, street, and city.");
      return false;
    }
    if (!address.state.trim()) {
      setAddressError("Please select your state or union territory.");
      return false;
    }
    if (!/^\d{6}$/.test(address.postalCode.trim())) {
      setAddressError("Please enter a valid 6-digit Indian PIN code.");
      return false;
    }
    setAddressError("");
    return true;
  };

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setPromoError("");
    setApplyingPromo(true);
    try {
      const res = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, orderValue: subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(data.error || "Invalid promo code");
        setAppliedPromo(null);
        sessionStorage.removeItem("pw_promo");
        return;
      }
      const next = { code: data.code, discount: data.discount };
      setAppliedPromo(next);
      sessionStorage.setItem("pw_promo", JSON.stringify(next));
      toast({
        title: "Promo applied",
        description: `Saved ${formatInr(data.discount)} with ${data.code}.`,
      });
    } catch {
      setPromoError("Could not validate promo code.");
    } finally {
      setApplyingPromo(false);
    }
  };

  const clearPromo = () => {
    setAppliedPromo(null);
    setPromoInput("");
    setPromoError("");
    try {
      sessionStorage.removeItem("pw_promo");
    } catch {
      // ignore
    }
  };

  const getShippingAddress = () => ({
    ...address,
    postalCode: address.postalCode.trim(),
    country: "India",
  });

  const submitServerOrder = async (payload: {
    paymentMethod: "razorpay" | "cod";
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
  }) => {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentMethod: payload.paymentMethod,
        razorpayOrderId: payload.razorpayOrderId,
        razorpayPaymentId: payload.razorpayPaymentId,
        razorpaySignature: payload.razorpaySignature,
        promoCode: appliedPromo?.code || undefined,
        shippingAddress: getShippingAddress(),
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to place order");
    }

    try {
      sessionStorage.removeItem("pw_promo");
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("cart-updated"));
    router.push(`/order-success?orderId=${encodeURIComponent(data.orderId)}`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError("");
    if (!validateAddress()) return;
    if (noPaymentMethodsEnabled) {
      const msg = "No payment method is currently enabled.";
      setCheckoutError(msg);
      toast({
        title: "Payments unavailable",
        description: msg,
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (paymentMethod === "cod") {
        await submitServerOrder({ paymentMethod: "cod" });
        return;
      }

      // Razorpay online flow — amount is recomputed strictly server-side
      const rzpOrderRes = await fetch("/api/payments/razorpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promoCode: appliedPromo?.code || undefined,
          shippingAddress: getShippingAddress(),
        }),
      });
      const rzpOrderData = await rzpOrderRes.json();
      if (!rzpOrderRes.ok) {
        throw new Error(rzpOrderData.error || "Failed to start Razorpay payment");
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error(
          "Could not load Razorpay checkout. Please check your connection and try again."
        );
      }

      const rzp = new window.Razorpay({
        key: rzpOrderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: rzpOrderData.amount,
        currency: rzpOrderData.currency || "INR",
        name: "PrintWibe",
        description: "Custom Print Order (GST Inclusive)",
        order_id: rzpOrderData.orderId,
        prefill: {
          name: customerInfo.name || "",
          email: customerInfo.email || "",
          contact: customerInfo.phone || "",
        },
        theme: { color: "#0f2744" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await submitServerOrder({
              paymentMethod: "razorpay",
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          } catch (err) {
            const reason =
              err instanceof Error ? err.message : "Please contact support.";
            const msg = `${reason} If money was taken, please do not pay again: check My Orders in a few minutes or contact support.`;
            setCheckoutError(msg);
            toast({
              title: "Payment verification failed",
              description: msg,
              variant: "destructive",
            });
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
      });
      rzp.on?.("payment.failed", (response) => {
        const msg =
          response?.error?.description ||
          response?.error?.reason ||
          "Razorpay payment failed. Please try again.";
        setCheckoutError(msg);
        toast({
          title: "Payment failed",
          description: msg,
          variant: "destructive",
        });
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not place your order.";
      setCheckoutError(msg);
      toast({
        title: "Checkout error",
        description: msg,
        variant: "destructive",
      });
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-white px-6 py-14 text-center">
        <Lock className="mx-auto h-10 w-10 text-[#0f2744]/40" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Sign in to checkout
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Sign in or create an account to complete your PrintWibe order.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login"
            className="rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-[#e2e8f0] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f2744] transition hover:bg-[#f1f5f9]"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#e2e8f0] bg-white px-6 py-14 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-[#0f2744]/40" />
        <h2 className="mt-4 text-xl font-semibold text-[#0f2744]">
          Your cart is empty
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Add products to your cart before proceeding to checkout.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex items-center rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985]"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handlePlaceOrder}
      className="grid grid-cols-1 gap-8 lg:grid-cols-3"
    >
      {/* Left: Address & Payment */}
      <div className="space-y-6 lg:col-span-2">
        {/* All-India Shipping Address */}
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

        {/* Payment Method — ONLY Razorpay & Cash on Delivery */}
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f1f5f9] text-[#0f2744]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0f2744]">
                Payment Method
              </h2>
              <p className="text-xs text-[#64748b]">
                Secure server-verified checkout. Listed prices are GST-inclusive.
              </p>
            </div>
          </div>

          {noPaymentMethodsEnabled ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Online payments and Cash on Delivery are currently paused. Please try again later or reach out via Bulk Quote.
            </div>
          ) : (
            <div className="space-y-3">
              {paymentOptions.razorpay.enabled && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                    paymentMethod === "razorpay"
                      ? "border-[#009fe3] bg-[#f0f9ff]"
                      : "border-[#e2e8f0] bg-white hover:bg-[#f8fafc]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="razorpay"
                    checked={paymentMethod === "razorpay"}
                    onChange={() => setPaymentMethod("razorpay")}
                    className="mt-1 accent-[#009fe3]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[#0369a1]" />
                      <span className="text-sm font-semibold text-[#0f2744]">
                        Razorpay Secure Checkout
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">
                      Pay instantly via UPI, Credit/Debit Cards, Net Banking &amp; Wallets.
                    </p>
                  </div>
                </label>
              )}

              {paymentOptions.cod.enabled && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                    paymentMethod === "cod"
                      ? "border-[#009fe3] bg-[#f0f9ff]"
                      : "border-[#e2e8f0] bg-white hover:bg-[#f8fafc]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="mt-1 accent-[#009fe3]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-[#0f2744]" />
                      <span className="text-sm font-semibold text-[#0f2744]">
                        Cash on Delivery (COD)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">
                      Pay with cash when your order arrives at your doorstep.
                    </p>
                  </div>
                </label>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right: Summary */}
      <div className="lg:col-span-1">
        <div className="sticky top-24 space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#0f2744]">Order Summary</h2>

          <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-3 text-sm">
                <img
                  src={item.image || "/placeholder.svg"}
                  alt={item.name}
                  className="h-12 w-12 shrink-0 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[#0f2744]">
                    {item.name}
                  </p>
                  <p className="text-xs text-[#64748b]">
                    Qty {item.quantity}
                    {item.variant.sku ? ` · ${item.variant.sku}` : ""}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-[#0f2744]">
                  {formatInr(
                    (item.unitPrice + item.customizationFee) * item.quantity
                  )}
                </p>
              </div>
            ))}
          </div>

          {/* Promo code */}
          <div className="space-y-2 border-t border-[#e2e8f0] pt-4">
            <label
              htmlFor="checkout-promo"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              <Tag className="h-3.5 w-3.5" />
              Promo Code
            </label>
            {appliedPromo ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                <span className="font-semibold text-emerald-800">
                  {appliedPromo.code} (−{formatInr(discount)})
                </span>
                <button
                  type="button"
                  onClick={clearPromo}
                  className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
                  aria-label="Remove promo code"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  id="checkout-promo"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="h-9 flex-1 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-xs text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={applyingPromo || !promoInput.trim()}
                  onClick={handleApplyPromo}
                  className="h-9 rounded-lg bg-[#0f2744] px-3 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-50"
                >
                  {applyingPromo ? "…" : "Apply"}
                </button>
              </div>
            )}
            {promoError && (
              <p className="text-xs text-rose-600">{promoError}</p>
            )}
          </div>

          <div className="space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
            <div className="flex justify-between text-[#475569]">
              <span>Items subtotal</span>
              <span className="font-medium tabular-nums text-[#0f172a]">
                {formatInr(itemsSubtotal)}
              </span>
            </div>
            {customizationSubtotal > 0 && (
              <div className="flex justify-between text-[#475569]">
                <span>Customization fees</span>
                <span className="font-medium tabular-nums text-[#0f172a]">
                  {formatInr(customizationSubtotal)}
                </span>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promo discount</span>
                <span className="font-semibold tabular-nums">
                  −{formatInr(discount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[#475569]">
              <span>Shipping</span>
              <span className="font-medium tabular-nums text-[#0f172a]">
                {shipping === 0 ? (
                  <span className="text-emerald-700">Free</span>
                ) : (
                  formatInr(shipping)
                )}
              </span>
            </div>

            <div className="flex items-baseline justify-between border-t border-[#e2e8f0] pt-3">
              <div>
                <p className="text-base font-bold text-[#0f2744]">Total</p>
                <p className="text-[11px] text-[#64748b]">GST inclusive</p>
              </div>
              <p className="text-xl font-bold tabular-nums text-[#0f2744]">
                {formatInr(total)}
              </p>
            </div>
          </div>

          {checkoutError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {checkoutError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || noPaymentMethodsEnabled}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0369a1] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing…
              </>
            ) : paymentMethod === "razorpay" ? (
              <>
                <Lock className="h-4 w-4" />
                Pay {formatInr(total)} with Razorpay
              </>
            ) : (
              <>Place COD Order ({formatInr(total)})</>
            )}
          </button>

          <p className="text-center text-[11px] text-[#64748b]">
            Final totals are verified securely on our server from live catalog prices.
          </p>
        </div>
      </div>
    </form>
  );
}

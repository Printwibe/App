"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CartClientItem } from "../cart-client";
import { extractShippingConfig, formatInr } from "@/lib/storefront";
import { useToast } from "@/hooks/use-toast";
import { loadRazorpayScript } from "./razorpay-script";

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

/** Cart, address, promo code, totals and payment for the checkout page. */
export function useCheckout() {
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

  const handlePlaceOrder = async (e: FormEvent) => {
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

  return {
    items,
    loading,
    unauthenticated,
    submitting,
    paymentOptions,
    paymentMethod,
    setPaymentMethod,
    savedAddresses,
    address,
    setAddress,
    addressError,
    checkoutError,
    promoInput,
    setPromoInput,
    appliedPromo,
    promoError,
    applyingPromo,
    itemsSubtotal,
    customizationSubtotal,
    discount,
    shipping,
    total,
    noPaymentMethodsEnabled,
    handleApplyPromo,
    clearPromo,
    handlePlaceOrder,
  };
}

export type Checkout = ReturnType<typeof useCheckout>;

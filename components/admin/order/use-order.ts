"use client";

import { useState, useEffect, useCallback } from "react";
import type { OrderData } from "./order-data";

/** Loads one order and holds everything the admin can change on it. */
export function useOrder(orderId: string) {
  const [order, setOrder] = useState<OrderData | null>(null);
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [isSavingTracking, setIsSavingTracking] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchOrder = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(orderId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          setOrder(data.order);
          setStatus(data.order.orderStatus || "pending");
          setPaymentStatus(data.order.paymentStatus || "pending");
          setCourierName(data.order.tracking?.courierName || "");
          setTrackingNumber(data.order.tracking?.trackingNumber || "");
          setTrackingUrl(data.order.tracking?.trackingUrl || "");
          return;
        }
      }
      setOrder(null);
    } catch (err) {
      console.error("Failed to fetch order:", err);
      setOrder(null);
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void fetchOrder();
  }, [fetchOrder]);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3000);
  };

  const handleStatusUpdate = async () => {
    if (!order) return;
    setIsSavingStatus(true);
    try {
      const payload: Record<string, string> = { status };
      if (status === "delivered") payload.paymentStatus = "paid";

      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showToast("error", data?.error || "Failed to update order status.");
        setStatus(order.orderStatus || "pending");
        return;
      }
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: status,
              ...(status !== "pending" ? { attention: undefined } : {}),
              ...(status === "delivered" ? { paymentStatus: "paid" } : {}),
            }
          : prev
      );
      if (status === "delivered") setPaymentStatus("paid");
      showToast("success", "Order status updated.");
    } catch {
      showToast("error", "Error updating order status.");
    } finally {
      setIsSavingStatus(false);
    }
  };

  const handlePaymentUpdate = async () => {
    if (!order) return;
    setIsSavingPayment(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus }),
      });
      if (!res.ok) {
        showToast("error", "Failed to update payment status.");
        setPaymentStatus(order.paymentStatus || "pending");
        return;
      }
      setOrder((prev) => (prev ? { ...prev, paymentStatus } : prev));
      showToast("success", "Payment status updated.");
    } catch {
      showToast("error", "Error updating payment status.");
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleTrackingUpdate = async () => {
    if (!order) return;
    const trimmedUrl = trackingUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      showToast("error", "Tracking URL must start with http:// or https://");
      return;
    }
    setIsSavingTracking(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracking: {
            courierName: courierName.trim(),
            trackingNumber: trackingNumber.trim(),
            trackingUrl: trimmedUrl,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "Failed to save tracking details.");
        return;
      }
      setOrder((prev) =>
        prev ? { ...prev, tracking: data.order?.tracking } : prev
      );
      setCourierName(data.order?.tracking?.courierName || "");
      setTrackingNumber(data.order?.tracking?.trackingNumber || "");
      setTrackingUrl(data.order?.tracking?.trackingUrl || "");
      showToast("success", "Tracking details saved.");
    } catch {
      showToast("error", "Error saving tracking details.");
    } finally {
      setIsSavingTracking(false);
    }
  };

  return {
    order,
    status,
    setStatus,
    paymentStatus,
    setPaymentStatus,
    courierName,
    setCourierName,
    trackingNumber,
    setTrackingNumber,
    trackingUrl,
    setTrackingUrl,
    isLoading,
    isSavingStatus,
    isSavingPayment,
    isSavingTracking,
    feedback,
    handleStatusUpdate,
    handlePaymentUpdate,
    handleTrackingUpdate,
  };
}

export type OrderControls = ReturnType<typeof useOrder>;

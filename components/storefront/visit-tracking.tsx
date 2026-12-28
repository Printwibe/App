"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { ADDED_TO_CART } from "@/lib/consent";

/** Only shown after the visitor accepted analytics cookies. */
export function VisitTracking({ gaMeasurementId }: { gaMeasurementId?: string }) {
  const pathname = usePathname();
  const waiting = useRef<{ pages: string[]; cart: string[] }>({ pages: [], cart: [] });

  useEffect(() => {
    const { pages } = waiting.current;
    if (pages.at(-1) !== pathname) pages.push(pathname);
  }, [pathname]);

  // Pages are collected here and sent together when the visitor leaves or
  // switches away, so a visit costs one or two requests instead of one per page.
  useEffect(() => {
    let referrer = "";
    try {
      referrer = new URL(document.referrer).hostname;
    } catch {
      // Opened directly, so there is no referrer.
    }
    const utmSource = new URLSearchParams(window.location.search).get("utm_source") ?? "";

    const send = () => {
      const { pages, cart } = waiting.current;
      if (pages.length === 0 && cart.length === 0) return;
      waiting.current = { pages: [], cart: [] };
      const body = JSON.stringify({
        pages: pages.slice(-50).map((page) => page.slice(0, 300)),
        cart: cart.slice(-50),
        referrer: referrer.slice(0, 200),
        utmSource: utmSource.slice(0, 100),
      });
      navigator.sendBeacon("/api/visit", new Blob([body], { type: "application/json" }));
    };
    const sendWhenHidden = () => {
      if (document.visibilityState === "hidden") send();
    };
    const addToCart = (event: Event) => {
      waiting.current.cart.push((event as CustomEvent<string>).detail);
    };
    document.addEventListener("visibilitychange", sendWhenHidden);
    window.addEventListener("pagehide", send);
    window.addEventListener(ADDED_TO_CART, addToCart);
    return () => {
      document.removeEventListener("visibilitychange", sendWhenHidden);
      window.removeEventListener("pagehide", send);
      window.removeEventListener(ADDED_TO_CART, addToCart);
    };
  }, []);

  return (
    <>
      <Analytics />
      {gaMeasurementId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`}
            strategy="afterInteractive"
          />
          <Script id="google-analytics" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(gaMeasurementId)});`}
          </Script>
        </>
      )}
    </>
  );
}

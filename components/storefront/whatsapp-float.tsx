"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { buildWhatsAppHref } from "@/lib/storefront";

interface WhatsAppFloatProps {
  whatsappNumber?: string;
  message?: string;
}

export function WhatsAppFloat({
  whatsappNumber,
  message = "Hi PrintWibe, I have a question about a custom print order.",
}: WhatsAppFloatProps) {
  const [resolvedNumber, setResolvedNumber] = useState<string | undefined>(
    whatsappNumber
  );

  useEffect(() => {
    if (whatsappNumber !== undefined) {
      setResolvedNumber(whatsappNumber);
      return;
    }

    let active = true;
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const num = data?.settings?.whatsappNumber;
        if (typeof num === "string") setResolvedNumber(num);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [whatsappNumber]);

  const href = buildWhatsAppHref(resolvedNumber, message);
  if (!href) {
    return null;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with PrintWibe on WhatsApp"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#16a34a] px-4 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#15803d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}

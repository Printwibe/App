"use client";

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
  const href = buildWhatsAppHref(whatsappNumber, message);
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

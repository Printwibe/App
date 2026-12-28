import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { generateInvoiceHTML, type InvoiceOrder, type InvoiceUser } from "@/lib/invoice";

/** Renders an invoice page that can run only its own print script. */
export function createInvoiceResponse(
  order: InvoiceOrder,
  user: InvoiceUser | null | undefined,
  settings?: Record<string, unknown> | null
): NextResponse {
  const nonce = crypto.randomBytes(16).toString("base64");
  const filename = String(order.orderId ?? "").replace(/[^a-zA-Z0-9_-]/g, "");

  return new NextResponse(generateInvoiceHTML(order, user, settings, nonce), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `inline; filename="invoice-${filename}.html"`,
      "Content-Security-Policy": [
        "default-src 'none'",
        "style-src 'unsafe-inline'",
        `script-src 'nonce-${nonce}'`,
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

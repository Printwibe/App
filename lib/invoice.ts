import { escapeHtmlDeep } from "@/lib/html";

interface InvoiceVariant {
  attributes?: Record<string, unknown>;
  size?: unknown;
  color?: unknown;
}

interface InvoiceItem {
  name?: string;
  isCustomized?: boolean;
  variant?: InvoiceVariant | null;
  quantity?: number;
  unitPrice?: number;
  itemTotal?: number;
}

interface InvoiceAddress {
  house?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface InvoiceOrder {
  orderId?: string;
  createdAt?: Date | string;
  orderStatus?: string;
  shippingAddress?: InvoiceAddress | null;
  items?: InvoiceItem[];
  subtotal?: number;
  shipping?: number;
  discount?: number;
  promoCode?: string;
  total?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  razorpayPaymentId?: string;
}

export interface InvoiceUser {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

function formatInvoiceVariant(variant: InvoiceVariant | null | undefined): string {
  if (!variant || typeof variant !== "object") return "Standard";
  if (variant.attributes && typeof variant.attributes === "object") {
    const entries = Object.entries(variant.attributes).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        String(value).trim().length > 0,
    );
    if (entries.length > 0) {
      return entries
        .map(([key, value]) => `${key}: ${String(value).trim()}`)
        .join(" · ");
    }
  }
  const parts = [variant.size, variant.color]
    .map((v) => (v !== undefined && v !== null ? String(v).trim() : ""))
    .filter((v) => v.length > 0);
  return parts.length > 0 ? parts.join(" / ") : "Standard";
}

function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function generateInvoiceHTML(
  rawOrder: InvoiceOrder,
  rawUser: InvoiceUser | null | undefined,
  rawSettings?: Record<string, unknown> | null,
  scriptNonce?: string,
) {
  // Customers control names, phones and addresses, so escape everything up front.
  const order = escapeHtmlDeep(rawOrder);
  const user = escapeHtmlDeep(rawUser);
  const settings = escapeHtmlDeep(rawSettings);

  const storeName = readTrimmedString(settings?.storeName) || "PrintWibe";
  const supportEmail = readTrimmedString(settings?.supportEmail);
  const supportPhone = readTrimmedString(settings?.phone);
  const hasStreetAddress = Boolean(
    readTrimmedString(settings?.address) ||
      readTrimmedString(settings?.city) ||
      readTrimmedString(settings?.state) ||
      readTrimmedString(settings?.postalCode),
  );
  const storeAddressParts = hasStreetAddress
    ? [
        settings?.address,
        settings?.city,
        settings?.state,
        settings?.postalCode,
        settings?.country,
      ]
        .map((p) => readTrimmedString(p))
        .filter((p) => p.length > 0)
    : [];
  const storeContactLine = [
    supportEmail ? `Email: ${supportEmail}` : "",
    supportPhone ? `Phone: ${supportPhone}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice - ${order.orderId}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      line-height: 1.6;
      color: #333;
      background: #f5f5f5;
      padding: 20px;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 0 10px rgba(0,0,0,0.1);
    }
    .header {
      border-bottom: 3px solid #000;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      font-size: 32px;
      font-weight: 600;
      margin-bottom: 5px;
    }
    .header .tagline {
      color: #666;
      font-size: 14px;
    }
    .invoice-info {
      display: flex;
      justify-content: space-between;
      margin-bottom: 30px;
    }
    .invoice-info div {
      flex: 1;
    }
    .invoice-info h3 {
      font-size: 14px;
      color: #666;
      margin-bottom: 5px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .invoice-info p {
      margin: 3px 0;
      font-size: 14px;
    }
    .invoice-number {
      font-size: 18px !important;
      font-weight: 600;
      color: #000;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 30px 0;
    }
    thead {
      background: #f8f8f8;
    }
    th {
      padding: 12px;
      text-align: left;
      font-weight: 600;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 2px solid #ddd;
    }
    td {
      padding: 12px;
      border-bottom: 1px solid #eee;
      font-size: 14px;
    }
    .text-right {
      text-align: right;
    }
    .totals {
      margin-left: auto;
      width: 300px;
      margin-top: 20px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      font-size: 14px;
    }
    .totals-row.total {
      border-top: 2px solid #000;
      margin-top: 10px;
      padding-top: 15px;
      font-weight: 600;
      font-size: 18px;
    }
    .footer {
      margin-top: 50px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      text-align: center;
      color: #666;
      font-size: 12px;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge-delivered { background: #d4edda; color: #155724; }
    .badge-shipped { background: #cce5ff; color: #004085; }
    .badge-processing { background: #e2e3e5; color: #383d41; }
    .badge-confirmed { background: #d1ecf1; color: #0c5460; }
    .badge-pending { background: #fff3cd; color: #856404; }
    .badge-cancelled { background: #f8d7da; color: #721c24; }
    @media print {
      body { background: white; padding: 0; }
      .invoice-container { box-shadow: none; padding: 20px; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <!-- Header -->
    <div class="header">
      <h1>${storeName}</h1>
      <p class="tagline">Wear Ideas | Built Excellence</p>
    </div>

    <!-- Invoice Info -->
    <div class="invoice-info">
      <div>
        <h3>Invoice To:</h3>
        <p><strong>${user?.name || "N/A"}</strong></p>
        <p>${user?.email || ""}</p>
        ${user?.phone ? `<p>${user.phone}</p>` : ""}
      </div>
      <div>
        <h3>Invoice Details:</h3>
        <p class="invoice-number">${order.orderId}</p>
        <p>Date: ${formatDate(order.createdAt)}</p>
        <p>Status: <span class="badge badge-${order.orderStatus}">${String(order.orderStatus || "").toUpperCase()}</span></p>
      </div>
    </div>

    <!-- Shipping Address -->
    <div style="margin-bottom: 30px;">
      <h3 style="font-size: 14px; color: #666; margin-bottom: 10px; text-transform: uppercase;">Shipping Address:</h3>
      <p style="font-size: 14px; line-height: 1.6;">
        ${order.shippingAddress?.house || ""}, ${order.shippingAddress?.street || ""}<br>
        ${order.shippingAddress?.city || ""}, ${order.shippingAddress?.state || ""} - ${order.shippingAddress?.postalCode || ""}<br>
        ${order.shippingAddress?.country || "India"}
      </p>
    </div>

    <!-- Items Table -->
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>Variant</th>
          <th class="text-right">Qty</th>
          <th class="text-right">Price</th>
          <th class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${(order.items || [])
          .map(
            (item: InvoiceItem) => `
          <tr>
            <td>
              ${item.name || "Product"}
              ${item.isCustomized ? '<br><span style="font-size: 12px; color: #666;">(Customized)</span>' : ""}
            </td>
            <td>${formatInvoiceVariant(item.variant)}</td>
            <td class="text-right">${item.quantity}</td>
            <td class="text-right">₹${Number(item.unitPrice || 0).toFixed(2)}</td>
            <td class="text-right">₹${Number(item.itemTotal || 0).toFixed(2)}</td>
          </tr>
        `,
          )
          .join("")}
      </tbody>
    </table>

    <!-- Totals -->
    <div class="totals">
      <div class="totals-row">
        <span>Subtotal:</span>
        <span>₹${Number(order.subtotal || 0).toFixed(2)}</span>
      </div>
      <div class="totals-row">
        <span>Shipping:</span>
        <span>₹${Number(order.shipping || 0).toFixed(2)}</span>
      </div>
      ${
        (order.discount ?? 0) > 0
          ? `
      <div class="totals-row" style="color: #28a745;">
        <span>Discount ${order.promoCode ? `(${order.promoCode})` : ""}:</span>
        <span>-₹${Number(order.discount || 0).toFixed(2)}</span>
      </div>
      `
          : ""
      }
      <div class="totals-row total">
        <span>Total Amount (GST inclusive):</span>
        <span>₹${Number(order.total || 0).toFixed(2)}</span>
      </div>
    </div>

    <!-- Payment Info -->
    <div style="margin-top: 30px; padding: 15px; background: #f8f8f8; border-radius: 4px;">
      <p style="font-size: 14px; margin-bottom: 5px;"><strong>Payment Method:</strong> ${
        order.paymentMethod === "cod" ||
        order.paymentMethod === "cash_on_delivery"
          ? "Cash on Delivery"
          : order.paymentMethod === "razorpay" ||
              order.paymentMethod === "online"
            ? "Razorpay (UPI / Card / Net Banking / Wallets)"
            : order.paymentMethod === "manual_upi"
              ? "UPI (Legacy Manual)"
              : order.paymentMethod === "manual_qr"
                ? "QR Code (Legacy Manual)"
                : order.paymentMethod || "N/A"
      }</p>
      <p style="font-size: 14px;"><strong>Payment Status:</strong> <span class="badge badge-${order.paymentStatus}">${String(order.paymentStatus || "").toUpperCase()}</span></p>
      ${
        order.razorpayPaymentId
          ? `<p style="font-size: 12px; margin-top: 5px; color: #666;">Transaction ID: ${order.razorpayPaymentId}</p>`
          : ""
      }
    </div>

    <!-- Footer -->
    <div class="footer">
      <p><strong>${storeName}</strong> - Wear Ideas | Built Excellence</p>
      ${storeContactLine ? `<p>${storeContactLine}</p>` : ""}
      ${storeAddressParts.length > 0 ? `<p>${storeAddressParts.join(", ")}</p>` : ""}
      <p style="margin-top: 10px;">Thank you for your business!</p>
    </div>
  </div>

  <script${scriptNonce ? ` nonce="${scriptNonce}"` : ""}>
    // Auto print when opened in new window
    if (window.location.search.includes('print=true')) {
      window.onload = function() {
        window.print();
      }
    }
  </script>
</body>
</html>
  `;
}

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyTestEnv } from "./helpers";

const PAYLOAD = `"><img src=x onerror=alert(1)>`;

describe("HTML escaping in invoices and emails", () => {
  before(() => applyTestEnv("mongodb://127.0.0.1:27017/unused"));

  it("escapes every customer-controlled invoice field and restricts scripts", async () => {
    const { createInvoiceResponse } = await import("@/lib/invoice-response");
    const res = createInvoiceResponse(
      {
        orderId: `PW-1${PAYLOAD}`,
        createdAt: new Date("2026-01-02"),
        orderStatus: PAYLOAD,
        paymentStatus: PAYLOAD,
        paymentMethod: PAYLOAD,
        razorpayPaymentId: PAYLOAD,
        promoCode: PAYLOAD,
        discount: 1,
        shippingAddress: {
          house: PAYLOAD,
          street: PAYLOAD,
          city: PAYLOAD,
          state: PAYLOAD,
          postalCode: PAYLOAD,
          country: PAYLOAD,
        },
        items: [
          {
            name: PAYLOAD,
            quantity: PAYLOAD as unknown as number,
            variant: { attributes: { [PAYLOAD]: PAYLOAD } },
          },
        ],
      },
      { name: PAYLOAD, email: PAYLOAD, phone: PAYLOAD },
      { storeName: PAYLOAD, supportEmail: PAYLOAD, phone: PAYLOAD, address: PAYLOAD }
    );
    const html = await res.text();
    assert.ok(!html.includes("<img"));
    assert.ok(html.includes("&lt;img"));
    assert.ok(html.includes("2 January 2026"));

    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = /script-src 'nonce-([^']+)'/.exec(csp)?.[1];
    assert.ok(nonce && html.includes(`<script nonce="${nonce}">`));
    assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
    assert.doesNotMatch(res.headers.get("content-disposition") ?? "", /[<>]/);
  });

  it("escapes customer-controlled values in every email template", async () => {
    const email = await import("@/lib/email");
    const order = {
      orderId: "1",
      orderNumber: "PW-1",
      customerEmail: PAYLOAD,
      customerName: PAYLOAD,
      total: 10,
      items: [{ name: PAYLOAD, quantity: 1, unitPrice: 10, customizationFee: 0 }],
      shippingAddress: { street: PAYLOAD, city: PAYLOAD, state: PAYLOAD, country: PAYLOAD, postalCode: PAYLOAD },
      paymentMethod: "cod",
      customizedItems: true,
    };
    const pages = [
      email.buildOrderConfirmationEmailHtml(order),
      email.buildAdminOrderEmailHtml(order),
      email.buildContactEmailHtml({ name: PAYLOAD, email: PAYLOAD, phone: PAYLOAD, subject: PAYLOAD, message: PAYLOAD }),
      email.buildPasswordResetEmailHtml({ email: "a@example.com", name: PAYLOAD, resetUrl: "https://shop.example/reset-password?token=abc" }),
      email.buildOrderShippedEmailHtml({ orderNumber: "PW-1", customerEmail: PAYLOAD, customerName: PAYLOAD, courierName: PAYLOAD, trackingNumber: PAYLOAD }),
    ];
    for (const html of pages) {
      assert.ok(!html.includes("<img"));
      assert.ok(html.includes("&lt;img"));
    }
    assert.ok(pages[3].includes('href="https://shop.example/reset-password?token=abc"'));
  });

  it("legal pages keep formatting but lose everything that can run code", async () => {
    const { sanitizePageHtml } = await import("@/lib/sanitize-page");
    const clean = sanitizePageHtml(
      '<h2>Returns</h2><p style="position:fixed" onclick="x()">Read <a href="https://a.example" target="_blank">this</a></p>' +
        '<ul><li>One</li></ul><script>alert(1)</script><img src="x" onerror="alert(1)">' +
        '<a href="javascript:alert(1)">bad</a><iframe src="https://evil.example"></iframe><form action="/x"></form>'
    );
    assert.match(clean, /<h2>Returns<\/h2><p>Read <a href="https:\/\/a\.example"/);
    assert.match(clean, /<ul><li>One<\/li><\/ul>/);
    assert.doesNotMatch(clean, /script|onerror|onclick|style|iframe|form/i);
  });

  it("logs never contain full email addresses", async () => {
    const { maskEmails } = await import("@/lib/logger");
    assert.equal(maskEmails("550 <priya.nair@example.com> rejected"), "550 <pr***@example.com> rejected");
    const source = fs.readFileSync("lib/email.ts", "utf8");
    assert.doesNotMatch(source, /console\.\w+\([^)]*\$\{[^}]*(?:mail|MAIL)/);
  });
});

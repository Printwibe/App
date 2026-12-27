import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function makeRequest(
  url: string,
  options: {
    method?: string;
    cookie?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
  });
}

describe("Ticket #33: Dynamic branding, invoices, emails, SEO & 404", () => {
  let adminToken: string;

  before(async () => {
    await startTestDb();
    const { generateAdminToken } = await import("@/lib/auth");
    adminToken = generateAdminToken(new ObjectId().toHexString());
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  it("admin invoice API reads store settings dynamically and formats dynamic variants without placeholders", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("settings").insertOne({
      storeName: "PrintWibe Studio",
      supportEmail: "hello@printwibe.in",
      phone: "+91 98200 11223",
      address: "42 MG Road",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411001",
      country: "India",
    });

    const userId = new ObjectId();
    await db.collection("users").insertOne({
      _id: userId,
      name: "Ananya Verma",
      email: "ananya@example.com",
      phone: "+91 99887 76655",
      role: "user",
      isActive: true,
      createdAt: new Date(),
    });

    const orderId = "PW-INV-3301";
    await db.collection("orders").insertOne({
      orderId,
      userId: userId.toHexString(),
      orderStatus: "confirmed",
      paymentStatus: "paid",
      paymentMethod: "razorpay",
      subtotal: 998,
      shipping: 50,
      discount: 0,
      total: 1048,
      createdAt: new Date("2026-01-15T10:00:00Z"),
      shippingAddress: {
        house: "12B",
        street: "Park Street",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400001",
        country: "India",
      },
      items: [
        {
          name: "Custom Ceramic Mug",
          quantity: 2,
          unitPrice: 499,
          itemTotal: 998,
          isCustomized: true,
          variant: {
            attributes: { Capacity: "325ml", Finish: "Glossy White" },
            size: "",
            color: "",
          },
        },
        {
          name: "Plain Gift Box",
          quantity: 1,
          unitPrice: 0,
          itemTotal: 0,
          isCustomized: false,
          variant: {
            size: "",
            color: "",
          },
        },
      ],
    });

    const { GET } = await import("@/app/api/v1/admin/orders/[id]/invoice/route");
    const res = await GET(
      makeRequest(`http://localhost:3000/api/v1/admin/orders/${orderId}/invoice`, {
        cookie: `admin-token=${adminToken}`,
      }),
      { params: Promise.resolve({ id: orderId }) }
    );

    assert.equal(res.status, 200);
    const html = await res.text();

    assert.ok(html.includes("PrintWibe Studio"), "invoice should use storeName from settings");
    assert.ok(html.includes("Wear Ideas | Built Excellence"), "invoice should use current tagline");
    assert.ok(html.includes("hello@printwibe.in"), "invoice should use supportEmail from settings");
    assert.ok(html.includes("+91 98200 11223"), "invoice should use phone from settings");
    assert.ok(html.includes("42 MG Road"), "invoice should use address from settings");
    assert.ok(html.includes("Capacity: 325ml"), "invoice should display dynamic variant attributes");
    assert.ok(html.includes("Finish: Glossy White"), "invoice should display dynamic variant attributes");

    assert.ok(!html.includes("Custom Print Solutions"), "invoice must not contain legacy tagline");
    assert.ok(!html.includes("contact@printwibe.com"), "invoice must not contain placeholder email");
    assert.ok(!html.includes("+91 XXX XXX XXXX"), "invoice must not contain placeholder phone");
    assert.ok(!html.includes("N/A / N/A"), "invoice must not render N/A / N/A variant placeholder");
  });

  it("invoice omits empty contact details cleanly without placeholders or lone India", async () => {
    const { generateInvoiceHTML } = await import("@/lib/invoice");
    const html = generateInvoiceHTML(
      {
        orderId: "PW-INV-EMPTY",
        createdAt: new Date("2026-01-15T10:00:00Z"),
        orderStatus: "pending",
        paymentStatus: "pending",
        paymentMethod: "cod",
        subtotal: 299,
        shipping: 0,
        discount: 0,
        total: 299,
        shippingAddress: {
          house: "1",
          street: "Main St",
          city: "Delhi",
          state: "Delhi",
          postalCode: "110001",
          country: "India",
        },
        items: [
          {
            name: "Classic Tee",
            quantity: 1,
            unitPrice: 299,
            itemTotal: 299,
            variant: { size: "L", color: "Black" },
          },
        ],
      },
      { name: "Rohan", email: "rohan@example.com" },
      { storeName: "PrintWibe", supportEmail: "", phone: "", address: "", city: "", state: "", postalCode: "", country: "India" }
    );

    assert.ok(html.includes("L / Black"), "legacy size/color should still render cleanly");
    assert.ok(!html.includes("contact@printwibe.com"));
    assert.ok(!html.includes("+91 XXX XXX XXXX"));
    assert.ok(!html.includes("Custom Print Solutions"));
    assert.ok(!html.includes("Email:  |"), "empty email should not leave dangling label");
    assert.ok(!html.includes("Phone: "), "empty phone should not leave dangling label");
  });

  it("transactional email builders use real settings, current copy, and 2-decimal subtotals", async () => {
    const emailMod = await import("@/lib/email");

    const confirmHtml = emailMod.buildOrderConfirmationEmailHtml({
      orderId: "db-id-1",
      orderNumber: "PW-1001",
      customerEmail: "buyer@example.com",
      customerName: "Priya",
      total: 599.5,
      storeName: "PrintWibe",
      supportEmail: "help@printwibe.in",
      items: [
        {
          name: "Custom Mug",
          quantity: 2,
          unitPrice: 199.5,
          customizationFee: 50.25,
        },
      ],
      shippingAddress: {
        street: "12 Residency Rd",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        postalCode: "560025",
      },
      paymentMethod: "razorpay",
      customizedItems: true,
    });

    assert.ok(confirmHtml.includes("help@printwibe.in"), "confirmation email must use settings supportEmail");
    assert.ok(confirmHtml.includes("₹499.50"), "line-item subtotal must be formatted to 2 decimals");
    assert.ok(confirmHtml.includes("PrintWibe"), "confirmation email must include PrintWibe branding");
    assert.ok(!confirmHtml.includes("custom merchandise"), "confirmation email must not say custom merchandise");
    assert.ok(!confirmHtml.includes("contact@printwibe.com"), "confirmation email must not contain placeholder email");

    const shippedHtml = emailMod.buildOrderShippedEmailHtml({
      orderNumber: "PW-1001",
      customerEmail: "buyer@example.com",
      customerName: "Priya",
      storeName: "PrintWibe",
      supportEmail: "help@printwibe.in",
      courierName: "Delhivery",
      trackingNumber: "DLV123456",
      trackingUrl: "https://delhivery.com/track/DLV123456",
    });

    assert.ok(shippedHtml.includes("help@printwibe.in"), "shipped email must use settings supportEmail");
    assert.ok(!shippedHtml.includes("contact@printwibe.com"), "shipped email must not contain placeholder email");

    const shippedNoSupportHtml = emailMod.buildOrderShippedEmailHtml({
      orderNumber: "PW-1002",
      customerEmail: "buyer@example.com",
      customerName: "Priya",
      supportEmail: "",
    });
    assert.ok(!shippedNoSupportHtml.includes("contact@printwibe.com"));
    assert.ok(!shippedNoSupportHtml.includes("contact us at "));
  });

  it("sitemap includes public/legal pages and active products, and excludes private/auth/cart routes", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();

    await db.collection("products").insertMany([
      {
        name: "Active Tee",
        slug: "active-tee",
        isActive: true,
        updatedAt: new Date("2026-01-10T00:00:00Z"),
      },
      {
        name: "Hidden Tee",
        slug: "hidden-tee",
        isActive: false,
        updatedAt: new Date("2026-01-10T00:00:00Z"),
      },
    ]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    for (const requiredPath of [
      "/products",
      "/bulk-quote",
      "/contact",
      "/privacy",
      "/terms",
      "/shipping",
      "/returns",
      "/products/active-tee",
    ]) {
      assert.ok(
        urls.some((u) => u.endsWith(requiredPath)),
        `sitemap must include ${requiredPath}, got: ${urls.join(", ")}`
      );
    }

    for (const excludedPath of ["/cart", "/login", "/register", "/products/hidden-tee"]) {
      assert.ok(
        !urls.some((u) => u.endsWith(excludedPath)),
        `sitemap must exclude ${excludedPath}, got: ${urls.join(", ")}`
      );
    }
  });

  it("missing product slug triggers Next.js 404 notFound() without loading.tsx streaming boundary", async () => {
    const loadingPath = path.join(process.cwd(), "app", "products", "loading.tsx");
    assert.equal(
      fs.existsSync(loadingPath),
      false,
      "app/products/loading.tsx must be removed so /products/[slug] returns real HTTP 404"
    );

    const { default: ProductPage } = await import("@/app/products/[slug]/page");
    await assert.rejects(
      () => ProductPage({ params: Promise.resolve({ slug: "nonexistent-slug" }) }),
      (err: unknown) => {
        const digest = (err as { digest?: string })?.digest || "";
        return digest.includes("NEXT_HTTP_ERROR_FALLBACK;404") || digest === "NEXT_NOT_FOUND";
      },
      "ProductPage must invoke notFound() for nonexistent slugs"
    );
  });

  it("removes template leftovers across package.json, icon.svg, layout metadata, register form, header and footer", () => {
    const root = process.cwd();
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    assert.equal(pkg.name, "printwibe");

    const iconSvg = fs.readFileSync(path.join(root, "public", "icon.svg"), "utf8");
    assert.ok(!iconSvg.includes("M101.141 53"), "public/icon.svg must not be the default v0 logo");

    const layoutSrc = fs.readFileSync(path.join(root, "app", "layout.tsx"), "utf8");
    assert.ok(!layoutSrc.includes("G-LFK96SY6DJ"), "layout must not hardcode GA measurement ID");
    assert.ok(!layoutSrc.includes("printwibe.com"), "layout must not contain printwibe.com");
    assert.ok(!layoutSrc.includes("instagram.com/print_wibe"), "layout must not hardcode stale social URL");
    assert.ok(!layoutSrc.includes('creator: "@printwibe"'), "layout must not hardcode stale twitter handle");

    const registerSrc = fs.readFileSync(path.join(root, "components", "auth", "register-form.tsx"), "utf8");
    assert.ok(!registerSrc.includes("John Doe"), "register form must not use John Doe placeholder");

    const headerSrc = fs.readFileSync(path.join(root, "components", "storefront", "site-header.tsx"), "utf8");
    assert.ok(headerSrc.includes("settings?.logoUrl"), "header must render configured settings.logoUrl");
    assert.ok(headerSrc.includes("Wear Ideas | Built Excellence"), "header must render tagline");

    const footerSrc = fs.readFileSync(path.join(root, "components", "storefront", "site-footer.tsx"), "utf8");
    assert.ok(footerSrc.includes("settings?.logoUrl"), "footer must render configured settings.logoUrl");
    assert.ok(footerSrc.includes("Wear Ideas | Built Excellence"), "footer must render tagline");
    assert.ok(footerSrc.includes("socialMedia"), "footer must render saved social media links");
  });
});

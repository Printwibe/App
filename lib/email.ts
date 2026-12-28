import nodemailer from "nodemailer";
import { logError } from "@/lib/logger";
import { env } from "./env";
import { escapeHtmlDeep } from "./html";

// Create reusable transporter
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth:
    env.GMAIL_USER && env.GMAIL_PASSWORD
      ? {
          user: env.GMAIL_USER,
          pass: env.GMAIL_PASSWORD,
        }
      : undefined,
});

// Check if email is configured
const isEmailConfigured = !!env.GMAIL_USER && !!env.GMAIL_PASSWORD;

export interface OrderEmailData {
  orderId: string;
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  total: number;
  storeName?: string;
  supportEmail?: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    customizationFee: number;
  }>;
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  paymentMethod: string;
  customizedItems: boolean;
}

/**
 * Build HTML for order confirmation email (exported for testing)
 */
export function buildOrderConfirmationEmailHtml(rawData: OrderEmailData): string {
  const data = escapeHtmlDeep(rawData);
  const storeName = data.storeName?.trim() || "PrintWibe";
  const supportEmail = data.supportEmail?.trim();
  const hasCustomFees = data.items.some((i) => i.customizationFee > 0);
  const itemsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #eee;">${
          item.name
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${
          item.quantity
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${item.unitPrice.toFixed(
          2,
        )}</td>
        ${
          hasCustomFees
            ? `<td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${item.customizationFee.toFixed(
                2,
              )}</td>`
            : ""
        }
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${(
          (item.unitPrice + item.customizationFee) *
          item.quantity
        ).toFixed(2)}</td>
      </tr>
    `,
    )
    .join("");

  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #0f2744; padding: 20px; text-align: center; color: white;">
            <h1 style="margin: 0;">Order Confirmed!</h1>
            <p style="color: #cbd5e1; margin: 5px 0;">${storeName} · Order #${
              data.orderNumber
            }</p>
          </div>
          
          <div style="padding: 20px; border: 1px solid #eee;">
            <h2 style="color: #0f2744; border-bottom: 2px solid #009fe3; padding-bottom: 10px;">Order Details</h2>
            
            <p><strong>Dear ${data.customerName},</strong></p>
            <p>Thank you for your order! We're getting your ${storeName} order ready.</p>
            
            <h3 style="color: #333; margin-top: 20px;">Items Ordered:</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background-color: #f9f9f9;">
                  <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Item</th>
                  <th style="padding: 10px; text-align: center; border-bottom: 2px solid #ddd;">Qty</th>
                  <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Price</th>
                  ${
                    hasCustomFees
                      ? `<th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Custom Fee</th>`
                      : ""
                  }
                  <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>
            
            <div style="margin-top: 20px; text-align: right;">
              <h3 style="color: #0f2744; font-size: 24px; margin: 10px 0;">Total: ₹${data.total.toFixed(
                2,
              )}</h3>
            </div>
            
            <h3 style="color: #333; margin-top: 20px;">Shipping Address:</h3>
            <p style="margin: 5px 0;">
              ${data.shippingAddress.street}<br>
              ${data.shippingAddress.city}, ${data.shippingAddress.state} ${
                data.shippingAddress.postalCode
              }<br>
              ${data.shippingAddress.country}
            </p>
            
            <h3 style="color: #333; margin-top: 20px;">Payment Method:</h3>
            <p style="margin: 5px 0;">${
              data.paymentMethod === "razorpay"
                ? "Online Payment (Razorpay)"
                : "Cash on Delivery"
            }</p>
            
            ${
              data.customizedItems
                ? `
              <div style="background-color: #fff3cd; padding: 15px; margin-top: 20px; border-radius: 5px;">
                <strong>⚠️ Custom Design Notice:</strong>
                <p style="margin: 5px 0;">Your order includes customized items. Our design team will review your artwork and may contact you for any adjustments.</p>
              </div>
            `
                : ""
            }
            
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #666; font-size: 12px;">
                ${
                  supportEmail
                    ? `If you have any questions about your order, please reply to this email or contact us at ${supportEmail}.`
                    : "If you have any questions about your order, please reply to this email."
                }
              </p>
              <p style="color: #666; font-size: 12px;">
                Best regards,<br>
                <strong>The ${storeName} Team</strong><br>
                <span>Wear Ideas | Built Excellence</span>
              </p>
            </div>
          </div>
        </div>
      `;
}

/**
 * Send order confirmation email to customer
 */
export async function sendOrderConfirmationEmail(data: OrderEmailData) {
  try {
    // Skip if email is not configured
    if (!isEmailConfigured) {
      console.warn(
        "Email not configured. Skipping customer confirmation email. Set GMAIL_USER and GMAIL_PASSWORD to enable.",
      );
      return;
    }

    const storeName = data.storeName?.trim() || "PrintWibe";
    const mailOptions = {
      from: `"${storeName}" <${env.GMAIL_USER}>`,
      to: data.customerEmail,
      subject: `Order Confirmation - ${data.orderNumber}`,
      html: buildOrderConfirmationEmailHtml(data),
    };

    await transporter.sendMail(mailOptions);
    console.log(`✓ Order confirmation email sent`);
    return true;
  } catch (error) {
    logError(error, { task: "Failed to send customer email" });
    return false;
  }
}

/** Build HTML for the admin new-order email (exported for testing) */
export function buildAdminOrderEmailHtml(rawData: OrderEmailData): string {
  const data = escapeHtmlDeep(rawData);
    const itemsHtml = data.items
      .map(
        (item) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #eee;">${
          item.name
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${
          item.quantity
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${item.unitPrice.toFixed(
          2,
        )}</td>
        ${
          item.customizationFee > 0
            ? `<td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${item.customizationFee.toFixed(
                2,
              )}</td>`
            : ""
        }
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${(
          (item.unitPrice + item.customizationFee) *
          item.quantity
        ).toFixed(2)}</td>
      </tr>
    `,
      )
      .join("");

  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #28a745; padding: 20px; text-align: center; color: white;">
            <h1 style="margin: 0;">🎉 New Order Received!</h1>
            <p style="margin: 5px 0; font-size: 18px;">Order #${
              data.orderNumber
            }</p>
          </div>
          
          <div style="padding: 20px; border: 1px solid #eee;">
            <h2 style="color: #333; border-bottom: 2px solid #28a745; padding-bottom: 10px;">Order Information</h2>
            
            <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 15px 0;">
              <p><strong>Customer:</strong> ${data.customerName}</p>
              <p><strong>Email:</strong> ${data.customerEmail}</p>
              <p><strong>Order Total:</strong> <span style="font-size: 20px; color: #28a745;">₹${data.total.toFixed(
                2,
              )}</span></p>
              <p><strong>Payment Method:</strong> ${
                data.paymentMethod === "razorpay"
                  ? "Online Payment"
                  : "Cash on Delivery"
              }</p>
            </div>
            
            <h3 style="color: #333; margin-top: 20px;">Items Ordered:</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background-color: #28a745; color: white;">
                  <th style="padding: 10px; text-align: left;">Item</th>
                  <th style="padding: 10px; text-align: center;">Qty</th>
                  <th style="padding: 10px; text-align: right;">Price</th>
                  ${
                    data.items.some((i) => i.customizationFee > 0)
                      ? `<th style="padding: 10px; text-align: right;">Custom</th>`
                      : ""
                  }
                  <th style="padding: 10px; text-align: right;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>
            
            <h3 style="color: #333; margin-top: 20px;">Shipping Address:</h3>
            <p style="margin: 5px 0;">
              ${data.shippingAddress.street}<br>
              ${data.shippingAddress.city}, ${data.shippingAddress.state} ${
                data.shippingAddress.postalCode
              }<br>
              ${data.shippingAddress.country}
            </p>
            
            ${
              data.customizedItems
                ? `
              <div style="background-color: #ffe6e6; padding: 15px; margin-top: 20px; border-left: 4px solid #dc3545;">
                <strong style="color: #dc3545;">⚠️ CUSTOM DESIGN ITEMS</strong>
                <p style="margin: 5px 0;">This order contains customized items that need design review.</p>
              </div>
            `
                : ""
            }
            
            <div style="margin-top: 20px;">
              <a href="${
                env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
              }/v1/admin/orders/${
                data.orderNumber
              }" style="background-color: #28a745; color: white; padding: 12px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
                View Order Details
              </a>
            </div>
            
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #666; font-size: 12px;">
                This is an automated notification. Please log in to your admin panel to manage this order.
              </p>
            </div>
          </div>
        </div>
      `;
}

/**
 * Send new order notification email to admin
 */
export async function sendAdminOrderNotification(data: OrderEmailData) {
  try {
    // Skip if email is not configured
    if (!isEmailConfigured) {
      console.warn(
        "Email not configured. Skipping admin notification email. Set GMAIL_USER and GMAIL_PASSWORD to enable.",
      );
      return;
    }

    const adminEmail = env.ADMIN_EMAIL;
    if (!adminEmail) {
      console.warn("ADMIN_EMAIL not configured, skipping admin notification");
      return false;
    }

    const mailOptions = {
      from: `"PrintWibe Orders" <${env.GMAIL_USER}>`,
      to: adminEmail,
      subject: `🎉 New Order Received - ${data.orderNumber}`,
      html: buildAdminOrderEmailHtml(data),
    };

    await transporter.sendMail(mailOptions);
    console.log(`✓ Admin notification email sent`);
    return true;
  } catch (error) {
    logError(error, { task: "Failed to send admin email" });
    return false;
  }
}

export interface ContactEmailData {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}

/** Build HTML for the contact form email (exported for testing) */
export function buildContactEmailHtml(rawData: ContactEmailData): string {
  const data = escapeHtmlDeep(rawData);
  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #f5f5f5; padding: 20px; text-align: center; border-bottom: 3px solid #007bff;">
            <h1 style="color: #333; margin: 0;">New Contact Form Submission</h1>
          </div>
          
          <div style="padding: 20px; border: 1px solid #eee;">
            <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px; margin-top: 0;">Contact Details</h2>
            
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 10px; background-color: #f9f9f9; font-weight: bold; width: 25%;">Name:</td>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">${data.name}</td>
              </tr>
              <tr>
                <td style="padding: 10px; background-color: #f9f9f9; font-weight: bold;">Email:</td>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">
                  <a href="mailto:${data.email}" style="color: #007bff; text-decoration: none;">${data.email}</a>
                </td>
              </tr>
              ${
                data.phone
                  ? `
              <tr>
                <td style="padding: 10px; background-color: #f9f9f9; font-weight: bold;">Phone:</td>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">
                  <a href="tel:${data.phone}" style="color: #007bff; text-decoration: none;">${data.phone}</a>
                </td>
              </tr>
              `
                  : ""
              }
              <tr>
                <td style="padding: 10px; background-color: #f9f9f9; font-weight: bold;">Subject:</td>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">${data.subject}</td>
              </tr>
            </table>

            <h3 style="color: #333; margin-top: 20px; margin-bottom: 10px;">Message:</h3>
            <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #007bff; border-radius: 4px;">
              <p style="color: #555; white-space: pre-wrap; word-wrap: break-word; margin: 0;">${data.message}</p>
            </div>

            <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #666; font-size: 12px; margin: 0;">
                <strong>Timestamp:</strong> ${new Date().toLocaleString()}
              </p>
              <p style="color: #666; font-size: 12px; margin: 5px 0;">
                Reply directly to <a href="mailto:${data.email}" style="color: #007bff; text-decoration: none;">${data.email}</a> or use your admin panel to manage this message.
              </p>
            </div>
          </div>
        </div>
      `;
}

/**
 * Send contact form notification email to admin
 */
export async function sendContactNotificationEmail(data: ContactEmailData) {
  try {
    // Skip if email is not configured
    if (!isEmailConfigured) {
      console.warn(
        "Email not configured. Skipping admin contact notification. Set GMAIL_USER and GMAIL_PASSWORD to enable.",
      );
      return false;
    }

    // Skip if admin email is not configured
    if (!env.ADMIN_EMAIL) {
      console.warn(
        "ADMIN_EMAIL not configured. Contact notification will not be sent.",
      );
      return false;
    }

    const mailOptions = {
      from: `"PrintWibe Contact Form" <${env.GMAIL_USER}>`,
      to: env.ADMIN_EMAIL,
      subject: `[CONTACT FORM] ${data.subject}`,
      html: buildContactEmailHtml(data),
      replyTo: data.email,
    };

    await transporter.sendMail(mailOptions);
    console.log(
      `✓ Contact notification email sent to admin`,
    );
    return true;
  } catch (error) {
    logError(error, { task: "Failed to send contact notification email" });
    return false;
  }
}

export interface OrderShippedEmailData {
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  storeName?: string;
  supportEmail?: string;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
}

/**
 * Build HTML for order shipped notification email (exported for testing)
 */
export function buildOrderShippedEmailHtml(
  rawData: OrderShippedEmailData,
): string {
  const data = escapeHtmlDeep(rawData);
  const storeName = data.storeName?.trim() || "PrintWibe";
  const supportEmail = data.supportEmail?.trim();
  const safeTrackingUrl =
    data.trackingUrl && /^https?:\/\//i.test(data.trackingUrl.trim())
      ? data.trackingUrl.trim()
      : undefined;
  const hasTracking = Boolean(
    data.courierName || data.trackingNumber || safeTrackingUrl,
  );
  const orderPageUrl = `${
    env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  }/profile/orders/${encodeURIComponent(data.orderNumber)}`;

  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #0f2744; padding: 20px; text-align: center; color: white;">
            <h1 style="margin: 0;">Your Order Has Shipped!</h1>
            <p style="margin: 6px 0 0; font-size: 16px;">${storeName} · Order #${data.orderNumber}</p>
          </div>
          
          <div style="padding: 20px; border: 1px solid #eee;">
            <p><strong>Dear ${data.customerName},</strong></p>
            <p>Great news — your ${storeName} order is on its way!</p>
            
            ${
              hasTracking
                ? `
              <div style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 6px; padding: 15px; margin: 20px 0;">
                <h3 style="color: #0f2744; margin: 0 0 10px;">Tracking Details</h3>
                ${
                  data.courierName
                    ? `<p style="margin: 4px 0;"><strong>Courier:</strong> ${data.courierName}</p>`
                    : ""
                }
                ${
                  data.trackingNumber
                    ? `<p style="margin: 4px 0;"><strong>Tracking / AWB Number:</strong> <span style="font-family: monospace;">${data.trackingNumber}</span></p>`
                    : ""
                }
                ${
                  safeTrackingUrl
                    ? `<p style="margin: 12px 0 0;"><a href="${safeTrackingUrl}" style="background-color: #009fe3; color: white; padding: 10px 18px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Track Shipment</a></p>`
                    : ""
                }
              </div>
            `
                : ""
            }
            
            <div style="margin-top: 20px;">
              <a href="${orderPageUrl}" style="background-color: #0f2744; color: white; padding: 10px 18px; text-decoration: none; border-radius: 5px; display: inline-block;">
                View Order Details
              </a>
            </div>
            
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #666; font-size: 12px;">
                ${
                  supportEmail
                    ? `If you have any questions about your shipment, please reply to this email or contact us at ${supportEmail}.`
                    : "If you have any questions about your shipment, please reply to this email."
                }
              </p>
              <p style="color: #666; font-size: 12px;">
                Best regards,<br>
                <strong>The ${storeName} Team</strong><br>
                <span>Wear Ideas | Built Excellence</span>
              </p>
            </div>
          </div>
        </div>
      `;
}

/**
 * Send shipping notification email to customer
 */
export async function sendOrderShippedEmail(data: OrderShippedEmailData) {
  try {
    if (!isEmailConfigured) {
      console.warn(
        "Email not configured. Skipping shipping notification email. Set GMAIL_USER and GMAIL_PASSWORD to enable.",
      );
      return false;
    }

    const storeName = data.storeName?.trim() || "PrintWibe";
    const mailOptions = {
      from: `"${storeName}" <${env.GMAIL_USER}>`,
      to: data.customerEmail,
      subject: `Your Order Has Shipped - ${data.orderNumber}`,
      html: buildOrderShippedEmailHtml(data),
    };

    await transporter.sendMail(mailOptions);
    console.log(`✓ Shipping notification email sent`);
    return true;
  } catch (error) {
    logError(error, { task: "Failed to send shipping notification email" });
    return false;
  }
}

export interface PasswordResetEmailData {
  email: string;
  name?: string | null;
  resetUrl: string;
  expiresInMinutes?: number;
  storeName?: string;
}

/** Build HTML for the password reset email (exported for testing) */
export function buildPasswordResetEmailHtml(rawData: PasswordResetEmailData): string {
  const data = escapeHtmlDeep(rawData);
  const expiryMinutes = data.expiresInMinutes ?? 60;
  const greetingName = data.name?.trim() || "Customer";
  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f2744;">
          <div style="background-color: #0f2744; padding: 24px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0; font-size: 22px;">PrintWibe</h1>
            <p style="color: #cbd5e1; margin: 6px 0 0; font-size: 13px;">Password Reset Request</p>
          </div>
          <div style="padding: 24px; border: 1px solid #e2e8f0; border-top: none; background-color: #ffffff;">
            <p style="margin-top: 0;">Hi ${greetingName},</p>
            <p>We received a request to reset the password for your PrintWibe account. Click the button below to choose a new password:</p>
            <div style="margin: 28px 0; text-align: center;">
              <a href="${data.resetUrl}" style="background-color: #009fe3; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block;">
                Reset Password
              </a>
            </div>
            <p style="font-size: 13px; color: #475569;">
              This link will expire in ${expiryMinutes} minutes and can only be used once. If the button above doesn't work, copy and paste this URL into your browser:
            </p>
            <p style="font-size: 12px; color: #0369a1; word-break: break-all;">${data.resetUrl}</p>
            <p style="font-size: 13px; color: #475569; margin-top: 24px;">
              If you didn't request a password reset, you can safely ignore this email — your password will stay unchanged.
            </p>
            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b;">
              <strong>The PrintWibe Team</strong>
            </div>
          </div>
        </div>
      `;
}

/**
 * Send password reset link email to customer
 */
export async function sendPasswordResetEmail(data: PasswordResetEmailData) {
  try {
    if (!isEmailConfigured) {
      console.warn(
        "Email not configured. Skipping password reset email. Set GMAIL_USER and GMAIL_PASSWORD to enable.",
      );
      return false;
    }

    const storeName = data.storeName?.trim() || "PrintWibe";

    const mailOptions = {
      from: `"${storeName}" <${env.GMAIL_USER}>`,
      to: data.email,
      subject: `Reset your ${storeName} password`,
      html: buildPasswordResetEmailHtml(data),
    };

    await transporter.sendMail(mailOptions);
    console.log(`✓ Password reset email sent`);
    return true;
  } catch (error) {
    logError(error, { task: "Failed to send password reset email" });
    return false;
  }
}

export interface ErrorAlertData {
  place: string;
  message: string;
  time: Date;
}

/**
 * Tells the owner about an unexpected server error
 */
export async function sendErrorAlertEmail(rawData: ErrorAlertData) {
  if (!isEmailConfigured || !env.ADMIN_EMAIL) return false;
  const data = escapeHtmlDeep({ place: rawData.place, message: rawData.message });
  const time = rawData.time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  await transporter.sendMail({
    from: `"PrintWibe Alerts" <${env.GMAIL_USER}>`,
    to: env.ADMIN_EMAIL,
    subject: `[PrintWibe] Website error in ${rawData.place}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px;">
        <h2 style="color: #0f2744;">Something failed on the website</h2>
        <p><strong>Where:</strong> ${data.place}</p>
        <p><strong>Error:</strong> ${data.message}</p>
        <p><strong>Time:</strong> ${time} (India)</p>
        <p>The full error is in Vercel, under Logs. You get this email at most once an hour for the same problem.</p>
      </div>
    `,
  });
  return true;
}

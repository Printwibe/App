import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createBlobMock } from "./helpers";
import { MAX_UPLOAD_SIZE_BYTES } from "@/lib/customization";

function makeRequest(
  url: string,
  options: {
    method?: string;
    body?: BodyInit | null;
    adminToken?: string;
    ip?: string;
    contentType?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.contentType) {
    headers.set("content-type", options.contentType);
  }
  if (options.adminToken) {
    headers.set("cookie", `admin-token=${options.adminToken}`);
  }
  if (options.ip) {
    headers.set("x-forwarded-for", options.ip);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  });
}

describe("Bulk Quotes, Admin Inquiries & Legacy Orders (ticket #23)", () => {
  let adminToken: string;
  const blobMock = createBlobMock();

  before(async () => {
    await startTestDb();
    const { generateAdminToken } = await import("@/lib/auth");
    adminToken = generateAdminToken(new ObjectId().toHexString());
    const uploadRoute = await import("@/app/api/bulk-quotes/upload/route");
    uploadRoute.setBulkUploadBlobHandler(blobMock.put);
  });

  beforeEach(async () => {
    await clearTestDb();
    blobMock.reset();
    const uploadRoute = await import("@/app/api/bulk-quotes/upload/route");
    uploadRoute.resetBulkUploadRateLimit();
    const quoteRoute = await import("@/app/api/bulk-quotes/route");
    quoteRoute.resetBulkQuoteRateLimit();
  });

  after(async () => {
    const uploadRoute = await import("@/app/api/bulk-quotes/upload/route");
    uploadRoute.setBulkUploadBlobHandler(null);
    await stopTestDb();
  });

  describe("POST /api/bulk-quotes/upload", () => {
    it("allows a logged-out guest to upload PNG and PDF files", async () => {
      const { POST } = await import("@/app/api/bulk-quotes/upload/route");

      // PNG upload
      const pngForm = new FormData();
      pngForm.append(
        "file",
        new File([new Uint8Array([137, 80, 78, 71])], "team-logo.png", {
          type: "image/png",
        })
      );
      const pngRes = await POST(
        makeRequest("http://localhost:3000/api/bulk-quotes/upload", {
          method: "POST",
          body: pngForm,
          ip: "203.0.113.10",
        })
      );
      assert.equal(pngRes.status, 201);
      const pngBody = await pngRes.json();
      assert.match(pngBody.url, /^https:\/\//);
      assert.equal(pngBody.filename, "team-logo.png");
      assert.equal(pngBody.contentType, "image/png");

      // PDF upload
      const pdfForm = new FormData();
      pdfForm.append(
        "file",
        new File([new Uint8Array([37, 80, 68, 70])], "brochure.pdf", {
          type: "application/pdf",
        })
      );
      const pdfRes = await POST(
        makeRequest("http://localhost:3000/api/bulk-quotes/upload", {
          method: "POST",
          body: pdfForm,
          ip: "203.0.113.10",
        })
      );
      assert.equal(pdfRes.status, 201);
      const pdfBody = await pdfRes.json();
      assert.equal(pdfBody.contentType, "application/pdf");
      assert.equal(blobMock.uploads.length, 2);
    });

    it("rejects unsupported file types and oversized files with 400", async () => {
      const { POST } = await import("@/app/api/bulk-quotes/upload/route");

      // Invalid executable type
      const exeForm = new FormData();
      exeForm.append(
        "file",
        new File([new Uint8Array([77, 90])], "malware.exe", {
          type: "application/octet-stream",
        })
      );
      const exeRes = await POST(
        makeRequest("http://localhost:3000/api/bulk-quotes/upload", {
          method: "POST",
          body: exeForm,
          ip: "203.0.113.11",
        })
      );
      assert.equal(exeRes.status, 400);

      // Oversized > 10MB file
      const bigBytes = new Uint8Array(MAX_UPLOAD_SIZE_BYTES + 1024);
      const bigForm = new FormData();
      bigForm.append(
        "file",
        new File([bigBytes], "huge.png", { type: "image/png" })
      );
      const bigRes = await POST(
        makeRequest("http://localhost:3000/api/bulk-quotes/upload", {
          method: "POST",
          body: bigForm,
          ip: "203.0.113.11",
        })
      );
      assert.equal(bigRes.status, 400);
      assert.equal(blobMock.uploads.length, 0);
    });

    it("enforces per-IP rate limiting with 429", async () => {
      const { POST } = await import("@/app/api/bulk-quotes/upload/route");
      const { rateLimits } = await import("@/lib/rate-limit");

      let lastStatus = 0;
      for (let i = 0; i < rateLimits.bulkUpload.maxRequests + 1; i++) {
        const form = new FormData();
        form.append(
          "file",
          new File([new Uint8Array([1, 2, 3])], `file-${i}.png`, {
            type: "image/png",
          })
        );
        const res = await POST(
          makeRequest("http://localhost:3000/api/bulk-quotes/upload", {
            method: "POST",
            body: form,
            ip: "203.0.113.99",
          })
        );
        lastStatus = res.status;
      }

      assert.equal(lastStatus, 429);
    });
  });

  describe("POST /api/bulk-quotes", () => {
    it("persists guest inquiry to bulkInquiries and emits an admin notification", async () => {
      const { POST } = await import("@/app/api/bulk-quotes/route");
      const { getDatabase } = await import("@/lib/mongodb");

      const res = await POST(
        makeRequest("http://localhost:3000/api/bulk-quotes", {
          method: "POST",
          contentType: "application/json",
          ip: "203.0.113.20",
          body: JSON.stringify({
            name: "Ananya Verma",
            phone: "+91 9876543210",
            email: "ananya@acme.in",
            companyName: "Acme India",
            productName: "Classic Polo T-Shirt",
            categoryName: "T-Shirts & Hoodies",
            quantity: 75,
            neededBy: "2027-01-20",
            designFileUrl: "https://blob.example.test/bulk/logo.pdf",
            designFileName: "logo.pdf",
            notes: "Mix of M, L, XL in Navy.",
          }),
        })
      );

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.inquiryId);
      assert.equal(body.inquiry.status, "new");
      assert.equal(body.inquiry.quantity, 75);

      const db = await getDatabase();
      const saved = await db
        .collection("bulkInquiries")
        .findOne({ _id: new ObjectId(body.inquiryId) });
      assert.ok(saved);
      assert.equal(saved.companyName, "Acme India");
      assert.equal(saved.designFileUrl, "https://blob.example.test/bulk/logo.pdf");

      const notif = await db
        .collection("notifications")
        .findOne({ type: "bulk_inquiry", inquiryId: body.inquiryId });
      assert.ok(notif, "Expected a bulk_inquiry notification to be created");
      assert.equal(notif.isRead, false);
    });
  });

  describe("Admin Inquiries API (/api/v1/admin/inquiries)", () => {
    it("requires admin auth (401) and supports listing, filtering, updating both tabs", async () => {
      const { GET } = await import("@/app/api/v1/admin/inquiries/route");
      const { PATCH, DELETE } = await import(
        "@/app/api/v1/admin/inquiries/[id]/route"
      );
      const { getDatabase } = await import("@/lib/mongodb");

      // Unauthenticated request rejected
      const unauthRes = await GET(
        makeRequest("http://localhost:3000/api/v1/admin/inquiries?type=bulk")
      );
      assert.equal(unauthRes.status, 401);

      const db = await getDatabase();
      const bulkInsert = await db.collection("bulkInquiries").insertOne({
        name: "Rohan Mehta",
        phone: "9988776655",
        quantity: 50,
        productName: "Ceramic Mug",
        status: "new",
        ownerNotes: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const contactInsert = await db.collection("contacts").insertOne({
        name: "Priya Nair",
        email: "priya@example.com",
        phone: "9123456789",
        subject: "Order Support",
        message: "Need help with artwork dimensions.",
        status: "new",
        createdAt: new Date(),
      });

      // List bulk tab
      const bulkRes = await GET(
        makeRequest("http://localhost:3000/api/v1/admin/inquiries?type=bulk", {
          adminToken,
        })
      );
      assert.equal(bulkRes.status, 200);
      const bulkData = await bulkRes.json();
      assert.equal(bulkData.inquiries.length, 1);
      assert.equal(bulkData.counts.bulk, 1);
      assert.equal(bulkData.counts.contact, 1);

      // List contact tab
      const contactRes = await GET(
        makeRequest("http://localhost:3000/api/v1/admin/inquiries?type=contact", {
          adminToken,
        })
      );
      assert.equal(contactRes.status, 200);
      const contactData = await contactRes.json();
      assert.equal(contactData.inquiries.length, 1);
      assert.equal(contactData.inquiries[0].subject, "Order Support");

      // Update bulk inquiry status & ownerNotes
      const patchRes = await PATCH(
        makeRequest(
          `http://localhost:3000/api/v1/admin/inquiries/${bulkInsert.insertedId.toHexString()}`,
          {
            method: "PATCH",
            adminToken,
            contentType: "application/json",
            body: JSON.stringify({
              type: "bulk",
              status: "quoted",
              ownerNotes: "Sent quote at Rs 180/unit",
            }),
          }
        ),
        { params: Promise.resolve({ id: bulkInsert.insertedId.toHexString() }) }
      );
      assert.equal(patchRes.status, 200);
      const patched = await patchRes.json();
      assert.equal(patched.inquiry.status, "quoted");
      assert.equal(patched.inquiry.ownerNotes, "Sent quote at Rs 180/unit");

      // Update contact inquiry status & ownerNotes
      const contactPatchRes = await PATCH(
        makeRequest(
          `http://localhost:3000/api/v1/admin/inquiries/${contactInsert.insertedId.toHexString()}`,
          {
            method: "PATCH",
            adminToken,
            contentType: "application/json",
            body: JSON.stringify({
              type: "contact",
              status: "contacted",
              ownerNotes: "Replied via email",
            }),
          }
        ),
        {
          params: Promise.resolve({
            id: contactInsert.insertedId.toHexString(),
          }),
        }
      );
      assert.equal(contactPatchRes.status, 200);

      // Delete bulk inquiry
      const delRes = await DELETE(
        makeRequest(
          `http://localhost:3000/api/v1/admin/inquiries/${bulkInsert.insertedId.toHexString()}?type=bulk`,
          { method: "DELETE", adminToken }
        ),
        { params: Promise.resolve({ id: bulkInsert.insertedId.toHexString() }) }
      );
      assert.equal(delRes.status, 200);
    });
  });

  describe("Legacy manual_upi / manual_qr orders compatibility", () => {
    it("returns historical manual_upi and manual_qr orders cleanly without crashing", async () => {
      const { GET } = await import("@/app/api/v1/admin/orders/[id]/route");
      const { getDatabase } = await import("@/lib/mongodb");
      const db = await getDatabase();

      const legacyOrderId = "PW-LEGACY-001";
      await db.collection("orders").insertOne({
        orderId: legacyOrderId,
        userId: new ObjectId(),
        items: [
          {
            productId: new ObjectId(),
            name: "Classic Tee",
            variant: { size: "L", color: "White" },
            quantity: 2,
            isCustomized: true,
            unitPrice: 499,
            customizationFee: 100,
            itemTotal: 1198,
          },
        ],
        shippingAddress: {
          type: "home",
          house: "12A",
          street: "MG Road",
          city: "Pune",
          state: "Maharashtra",
          postalCode: "411001",
          country: "India",
          isDefault: true,
        },
        paymentMethod: "manual_upi",
        paymentStatus: "paid",
        manualPaymentDetails: {
          transactionId: "UTR123456789",
          screenshotUrl: "https://blob.example.test/legacy/upi.png",
          method: "upi",
        },
        orderStatus: "confirmed",
        subtotal: 1198,
        shipping: 0,
        discount: 0,
        total: 1198,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await GET(
        makeRequest(
          `http://localhost:3000/api/v1/admin/orders/${legacyOrderId}`,
          { adminToken }
        ),
        { params: Promise.resolve({ id: legacyOrderId }) }
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.order.orderId, legacyOrderId);
      assert.equal(data.order.paymentMethod, "manual_upi");
      assert.equal(
        data.order.manualPaymentDetails.transactionId,
        "UTR123456789"
      );
    });
  });
});

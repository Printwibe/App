import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

function createCronRequest(authHeader?: string) {
  const headers = new Headers();
  if (authHeader !== undefined) {
    headers.set("authorization", authHeader);
  }
  return new NextRequest("http://localhost:3000/api/cron/cleanup-designs", {
    method: "GET",
    headers,
  });
}

describe("Security, cron job & legacy cleanup (#28)", () => {
  const originalCronSecret = process.env.CRON_SECRET;

  before(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    process.env.CRON_SECRET = "test-cron-secret-value";
  });

  after(async () => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
    await stopTestDb();
  });

  it("removes unauthenticated legacy QR upload and manual UPI screenshot endpoints", () => {
    const legacyUploadQr = path.resolve(
      process.cwd(),
      "app/api/v1/admin/upload-qr/route.ts"
    );
    const legacyPaymentScreenshot = path.resolve(
      process.cwd(),
      "app/api/upload-payment-screenshot/route.ts"
    );
    const legacyCronFile = path.resolve(
      process.cwd(),
      "app/api/cron/cleanup-designs.ts"
    );

    assert.equal(
      fs.existsSync(legacyUploadQr),
      false,
      "app/api/v1/admin/upload-qr/route.ts should be removed"
    );
    assert.equal(
      fs.existsSync(legacyPaymentScreenshot),
      false,
      "app/api/upload-payment-screenshot/route.ts should be removed"
    );
    assert.equal(
      fs.existsSync(legacyCronFile),
      false,
      "legacy non-route cron file app/api/cron/cleanup-designs.ts should be replaced by route.ts"
    );
  });

  it("GET /api/cron/cleanup-designs rejects requests when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;
    const { GET } = await import("@/app/api/cron/cleanup-designs/route");

    const response = await GET(createCronRequest("Bearer anything"));
    assert.equal(response.status, 401);
  });

  it("GET /api/cron/cleanup-designs rejects missing or invalid Bearer secret", async () => {
    const { GET } = await import("@/app/api/cron/cleanup-designs/route");

    const missingRes = await GET(createCronRequest());
    assert.equal(missingRes.status, 401);

    const wrongRes = await GET(createCronRequest("Bearer wrong-secret"));
    assert.equal(wrongRes.status, 401);
  });

  it("GET /api/cron/cleanup-designs filters by orderStatus ('delivered' / 'cancelled') and age cutoffs", async () => {
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const orders = db.collection("orders");

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    await orders.insertMany([
      {
        orderId: "PW-DELIVERED-OLD",
        userId: new ObjectId(),
        orderStatus: "delivered",
        items: [],
        createdAt: new Date(now - 200 * dayMs),
        updatedAt: new Date(now - 200 * dayMs),
      },
      {
        orderId: "PW-DELIVERED-RECENT",
        userId: new ObjectId(),
        orderStatus: "delivered",
        items: [],
        createdAt: new Date(now - 30 * dayMs),
        updatedAt: new Date(now - 30 * dayMs),
      },
      {
        orderId: "PW-CANCELLED-OLD",
        userId: new ObjectId(),
        orderStatus: "cancelled",
        items: [],
        createdAt: new Date(now - 120 * dayMs),
        updatedAt: new Date(now - 120 * dayMs),
      },
      {
        orderId: "PW-CANCELLED-RECENT",
        userId: new ObjectId(),
        orderStatus: "cancelled",
        items: [],
        createdAt: new Date(now - 20 * dayMs),
        updatedAt: new Date(now - 20 * dayMs),
      },
      {
        orderId: "PW-LEGACY-STATUS-ONLY",
        userId: new ObjectId(),
        status: "canceled",
        items: [],
        createdAt: new Date(now - 200 * dayMs),
        updatedAt: new Date(now - 200 * dayMs),
      },
    ]);

    const { GET } = await import("@/app/api/cron/cleanup-designs/route");
    const response = await GET(
      createCronRequest("Bearer test-cron-secret-value")
    );
    assert.equal(response.status, 200);

    const body = (await response.json()) as {
      success: boolean;
      summary: {
        deliveredOrdersProcessed: number;
        cancelledOrdersProcessed: number;
        ordersSuccessful: number;
        errors: number;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.summary.deliveredOrdersProcessed, 1);
    assert.equal(body.summary.cancelledOrdersProcessed, 1);
    assert.equal(body.summary.ordersSuccessful, 2);
    assert.equal(body.summary.errors, 0);
  });
});

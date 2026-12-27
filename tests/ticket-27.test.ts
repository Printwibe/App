import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

async function createSeededUser(overrides: Record<string, unknown> = {}) {
  const { getDatabase } = await import("@/lib/mongodb");
  const { hashPassword, generateToken } = await import("@/lib/auth");
  const db = await getDatabase();
  const password = overrides.plainPassword ? String(overrides.plainPassword) : "ValidPass123";
  const hashedPassword = await hashPassword(password);
  const userId = new ObjectId();

  const doc = {
    _id: userId,
    name: "Aarav Sharma",
    email: `aarav-${userId.toString()}@example.com`,
    phone: "+91 98765 43210",
    dob: new Date("1995-04-12T00:00:00.000Z"),
    password: hashedPassword,
    role: "user" as const,
    status: "active" as const,
    addresses: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
  delete (doc as Record<string, unknown>).plainPassword;

  await db.collection("users").insertOne(doc);
  const token = generateToken(userId.toString(), "user");
  return { db, userId, doc, token, password };
}

function jsonRequest(url: string, method: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers["cookie"] = `auth-token=${token}`;
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Ticket #27: Toasts, profile/address safety, deactivation & password parity", () => {
  before(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await stopTestDb();
  });

  it("PUT /api/user/profile preserves omitted name, phone, and dob fields", async () => {
    const { db, userId, token } = await createSeededUser();
    const { PUT } = await import("@/app/api/user/profile/route");

    // Update only name
    const res1 = await PUT(
      jsonRequest("http://localhost:3000/api/user/profile", "PUT", { name: "Aarav K. Sharma" }, token)
    );
    assert.equal(res1.status, 200);

    let updated = await db.collection("users").findOne({ _id: userId });
    assert.equal(updated?.name, "Aarav K. Sharma");
    assert.equal(updated?.phone, "+91 98765 43210");
    assert.ok(updated?.dob instanceof Date);

    // Update only phone
    const res2 = await PUT(
      jsonRequest("http://localhost:3000/api/user/profile", "PUT", { phone: "+91 99999 00000" }, token)
    );
    assert.equal(res2.status, 200);

    updated = await db.collection("users").findOne({ _id: userId });
    assert.equal(updated?.name, "Aarav K. Sharma");
    assert.equal(updated?.phone, "+91 99999 00000");
    assert.ok(updated?.dob instanceof Date);
  });

  it("addresses CRUD endpoints persist changes without overwriting user name, phone, or dob", async () => {
    const { db, userId, token } = await createSeededUser();
    const { GET, POST } = await import("@/app/api/user/addresses/route");
    const { PUT, DELETE } = await import("@/app/api/user/addresses/[id]/route");

    // Add first address
    const addRes = await POST(
      jsonRequest(
        "http://localhost:3000/api/user/addresses",
        "POST",
        {
          type: "home",
          house: "12B",
          street: "MG Road",
          city: "Pune",
          state: "Maharashtra",
          postalCode: "411001",
          country: "India",
          isDefault: true,
        },
        token
      )
    );
    assert.equal(addRes.status, 200);
    const added = await addRes.json();
    const addressId = String(added.address._id);
    assert.ok(ObjectId.isValid(addressId));

    // Invalid ID rejected cleanly with 400
    const badPut = await PUT(
      jsonRequest(
        "http://localhost:3000/api/user/addresses/not-an-object-id",
        "PUT",
        { house: "99Z" },
        token
      ),
      { params: Promise.resolve({ id: "not-an-object-id" }) }
    );
    assert.equal(badPut.status, 400);

    // Edit address
    const editRes = await PUT(
      jsonRequest(
        `http://localhost:3000/api/user/addresses/${addressId}`,
        "PUT",
        {
          type: "work",
          house: "404",
          street: "Baner Road",
          city: "Pune",
          state: "Maharashtra",
          postalCode: "411045",
          country: "India",
          isDefault: true,
        },
        token
      ),
      { params: Promise.resolve({ id: addressId }) }
    );
    assert.equal(editRes.status, 200);

    // List confirms edit persisted
    const listRes = await GET(
      jsonRequest("http://localhost:3000/api/user/addresses", "GET", undefined, token)
    );
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.equal(list.length, 1);
    assert.equal(list[0].type, "work");
    assert.equal(list[0].house, "404");

    // Delete address
    const delRes = await DELETE(
      jsonRequest(`http://localhost:3000/api/user/addresses/${addressId}`, "DELETE", undefined, token),
      { params: Promise.resolve({ id: addressId }) }
    );
    assert.equal(delRes.status, 200);

    const userAfter = await db.collection("users").findOne({ _id: userId });
    assert.equal(userAfter?.addresses.length, 0);
    assert.equal(userAfter?.name, "Aarav Sharma");
    assert.equal(userAfter?.phone, "+91 98765 43210");
    assert.ok(userAfter?.dob instanceof Date);
  });

  it("blocks users marked status: inactive on login, session resolution, profile, addresses, and checkout", async () => {
    const { db, doc, token, password } = await createSeededUser({ status: "inactive" });
    const { POST: loginPOST } = await import("@/app/api/auth/login/route");
    const { getRequestUser } = await import("@/lib/checkout");
    const { GET: profileGET } = await import("@/app/api/user/profile/route");
    const { GET: addressesGET } = await import("@/app/api/user/addresses/route");
    const { POST: orderPOST } = await import("@/app/api/orders/route");
    const { POST: rzpPOST } = await import("@/app/api/payments/razorpay/route");

    // 1. Login rejected
    const loginRes = await loginPOST(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: doc.email,
        password,
      })
    );
    assert.equal(loginRes.status, 403);

    // 2. Session resolution returns null
    const resolved = await getRequestUser(
      jsonRequest("http://localhost:3000/api/auth/me", "GET", undefined, token),
      db
    );
    assert.equal(resolved, null);

    // 3. Profile & Addresses reject with 401
    const profileRes = await profileGET(
      jsonRequest("http://localhost:3000/api/user/profile", "GET", undefined, token)
    );
    assert.equal(profileRes.status, 401);

    const addrRes = await addressesGET(
      jsonRequest("http://localhost:3000/api/user/addresses", "GET", undefined, token)
    );
    assert.equal(addrRes.status, 401);

    // 4. Checkout order placement & Razorpay init reject with 401
    const orderRes = await orderPOST(
      jsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          paymentMethod: "cod",
          shippingAddress: {
            house: "1",
            street: "Main St",
            city: "Pune",
            state: "Maharashtra",
            postalCode: "411001",
            country: "India",
          },
        },
        token
      )
    );
    assert.equal(orderRes.status, 401);

    const rzpRes = await rzpPOST(
      jsonRequest("http://localhost:3000/api/payments/razorpay", "POST", {}, token)
    );
    assert.equal(rzpRes.status, 401);
  });

  it("PUT /api/user/password enforces 8-character minimum matching registration", async () => {
    const { db, userId, token, password } = await createSeededUser();
    const { PUT } = await import("@/app/api/user/password/route");
    const { verifyPassword } = await import("@/lib/auth");

    // 7-char password must be rejected
    const shortRes = await PUT(
      jsonRequest(
        "http://localhost:3000/api/user/password",
        "PUT",
        { currentPassword: password, newPassword: "Short7!" },
        token
      )
    );
    assert.equal(shortRes.status, 400);
    const shortBody = await shortRes.json();
    assert.match(String(shortBody.error), /8 characters/i);

    // 8-char password must succeed
    const okRes = await PUT(
      jsonRequest(
        "http://localhost:3000/api/user/password",
        "PUT",
        { currentPassword: password, newPassword: "Valid8!!" },
        token
      )
    );
    assert.equal(okRes.status, 200);

    const updated = await db.collection("users").findOne({ _id: userId });
    assert.ok(await verifyPassword("Valid8!!", String(updated?.password)));
  });

  it("mounts both Radix and Sonner toasters in root layout, wires addresses UI to dedicated endpoints, and keeps admin customers null-safe", () => {
    const layoutSource = fs.readFileSync(path.resolve(process.cwd(), "app/layout.tsx"), "utf8");
    assert.match(layoutSource, /@\/components\/ui\/toaster/);
    assert.match(layoutSource, /@\/components\/ui\/sonner/);
    assert.match(layoutSource, /<Toaster\s*\/>/);
    assert.match(layoutSource, /<SonnerToaster\b/);

    const addressesUi = fs.readFileSync(path.resolve(process.cwd(), "app/profile/addresses/page.tsx"), "utf8");
    assert.match(addressesUi, /\/api\/user\/addresses/);
    assert.doesNotMatch(addressesUi, /\/api\/user\/profile/);

    const settingsUi = fs.readFileSync(path.resolve(process.cwd(), "app/profile/settings/page.tsx"), "utf8");
    assert.match(settingsUi, /length\s*<\s*8/);
    assert.doesNotMatch(settingsUi, /length\s*<\s*6/);

    const customersUi = fs.readFileSync(path.resolve(process.cwd(), "app/v1/admin/customers/page.tsx"), "utf8");
    assert.match(customersUi, /\(customer\.name \|\| ""\)\.toLowerCase\(\)/);
    assert.match(customersUi, /\(customer\.email \|\| ""\)\.toLowerCase\(\)/);
    assert.match(customersUi, /Unnamed Customer/);
  });
});

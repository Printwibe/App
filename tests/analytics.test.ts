import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createTestAdminToken } from "./helpers";

let db: Db;
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";

function visitRequest(body: object, cookie: string, headers: Record<string, string> = {}) {
  return new NextRequest("https://shop.example/api/visit", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": PHONE, cookie, ...headers },
    body: JSON.stringify(body),
  });
}
const send = async (body: object, cookie = "pw_consent=all", headers = {}) =>
  (await import("@/app/api/visit/route")).POST(visitRequest(body, cookie, headers));
const cookiesOf = (response: Response) =>
  response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
const visits = () => db.collection("visits").find().toArray();

before(async () => {
  db = (await startTestDb()).db;
});
beforeEach(clearTestDb);
after(stopTestDb);

describe("Visit tracking", () => {
  it("stores nothing and sets no cookie without permission, for admins and for bots", async () => {
    const body = { pages: ["/"], cart: [] };
    const responses = [
      await send(body, ""),
      await send(body, "pw_consent=essential"),
      await send(body, "pw_consent=all; admin-token=x"),
      await send(body, "pw_consent=all", { "user-agent": "Googlebot/2.1" }),
    ];
    for (const response of responses) {
      assert.equal(response.status, 204);
      assert.equal(response.headers.getSetCookie().length, 0);
    }
    assert.equal((await visits()).length, 0);
  });

  it("joins the reports of one visit and keeps no private details", async () => {
    const first = await send(
      { pages: ["/", "/products/red-mug?ref=asha@example.com", "/v1/admin"], cart: ["red-mug"], referrer: "www.google.co.in" },
      "pw_consent=all",
      { "x-forwarded-for": "203.0.113.9" }
    );
    assert.equal(first.status, 204);
    for (const cookie of first.headers.getSetCookie()) assert.match(cookie, /HttpOnly/i);
    await send(
      { pages: ["/checkout", "/order-success", "/profile/orders/PW-2026-12345678", "/asha@example.com"], cart: [], referrer: "" },
      `pw_consent=all; ${cookiesOf(first)}`
    );

    const [visit, ...others] = await visits();
    assert.equal(others.length, 0);
    assert.deepEqual(visit.pages, ["/", "/products/red-mug", "/checkout", "/order-success", "/profile", "/other"]);
    assert.deepEqual(visit.steps, ["product", "cart", "checkout", "order"]);
    assert.equal(visit.source, "Google");
    assert.equal(visit.device, "mobile");
    assert.doesNotMatch(JSON.stringify(visit), /asha|203\.0|12345678/);
  });

  it("refuses wrong data", async () => {
    assert.equal((await send({ pages: "x", cart: [] })).status, 400);
    assert.equal((await send({ pages: [], cart: [{ $gt: "" }] })).status, 400);
    assert.equal((await send({ pages: Array(51).fill("/"), cart: [] })).status, 400);
  });

  it("deletes the visits and cookies of a visitor who says no later", async () => {
    const mine = await send({ pages: ["/"], cart: [] });
    await send({ pages: ["/products"], cart: [] });
    const { DELETE } = await import("@/app/api/visit/route");
    const response = await DELETE(
      new NextRequest("https://shop.example/api/visit", { method: "DELETE", headers: { cookie: cookiesOf(mine) } })
    );
    assert.equal(response.status, 204);
    assert.match(response.headers.getSetCookie().join(), /pw_vid=;/);
    const left = await visits();
    assert.deepEqual(left.map((visit) => visit.pages), [["/products"]]);
  });

  it("names the common sources", async () => {
    const { visitSource } = await import("@/lib/visits");
    assert.equal(visitSource("", "", "printwibe.com"), "Direct");
    assert.equal(visitSource("www.printwibe.com", "", "printwibe.com"), "Direct");
    assert.equal(visitSource("l.instagram.com", "", "x"), "Instagram");
    assert.equal(visitSource("google.com", "whatsapp", "x"), "WhatsApp");
    assert.equal(visitSource("notgoogle.com", "", "x"), "notgoogle.com");
    assert.equal(visitSource("", "<script>", "x"), "Other");
  });
});

describe("Analytics report", () => {
  // 28 December 2026, 01:00 in India, which is still 27 December in UTC.
  const now = new Date("2026-12-27T19:30:00Z");
  const mug = new ObjectId();
  const tee = new ObjectId();
  const [asha, ravi] = [new ObjectId(), new ObjectId()];

  const order = (createdAt: string, userId: ObjectId, changes: object = {}) => ({
    orderId: `PW-${new ObjectId()}`,
    userId,
    items: [{ productId: mug, name: "Mug", quantity: 2, isCustomized: true, unitPrice: 100, itemTotal: 200 }],
    shippingAddress: { city: "Pune", state: "Maharashtra" },
    subtotal: 200,
    shipping: 50,
    discount: 0,
    total: 250,
    paymentMethod: "cod",
    paymentStatus: "pending",
    orderStatus: "confirmed",
    createdAt: new Date(createdAt),
    ...changes,
  });

  async function seed() {
    await db.collection("categories").insertOne({ name: "Mugs", slug: "mugs" });
    await db.collection("products").insertOne({ _id: mug, name: "Red Mug", slug: "red-mug", category: "mugs" });
    await db.collection("orders").insertMany([
      order("2026-12-27T18:40:00Z", asha), // 28 Dec, 00:10 in India
      order("2026-12-27T18:20:00Z", ravi, {
        // 27 Dec, 23:50 in India
        paymentMethod: "razorpay",
        paymentStatus: "paid",
        promoCode: "SAVE",
        discount: 50,
        total: 500,
        shippingAddress: { city: " pune " },
        items: [{ productId: tee, name: "Old Tee", quantity: 1, isCustomized: false, unitPrice: 500 }],
      }),
      order("2026-12-26T10:00:00Z", ravi, { orderStatus: "cancelled" }),
      order("2026-12-26T10:00:00Z", ravi, { paymentStatus: "failed" }),
      order("2026-12-18T10:00:00Z", asha), // In the 7 days before
    ]);
  }

  it("counts real orders only, and compares with the days before", async () => {
    await seed();
    const { buildAnalyticsReport } = await import("@/lib/analytics-report");
    const { sales, trend } = await buildAnalyticsReport(db, "7d", now);
    assert.deepEqual(sales.current, { sales: 750, paid: 500, discount: 50, orders: 2, items: 3, customers: 2 });
    assert.equal(sales.previous.sales, 250);
    assert.equal(sales.cancelledOrders, 1);
    assert.deepEqual([sales.newCustomers, sales.returningCustomers], [1, 1]);
    assert.deepEqual(sales.products, [
      { slug: null, name: "Old Tee", quantity: 1, sales: 500 },
      { slug: "red-mug", name: "Red Mug", quantity: 2, sales: 200 },
    ]);
    assert.deepEqual(sales.categories.map((row) => row.name), ["Other", "Mugs"]);
    assert.deepEqual(sales.printed, { customized: 2, plain: 1 });
    assert.deepEqual(sales.cities, [{ name: "Pune", orders: 2, sales: 750 }]);
    assert.deepEqual(sales.promoCodes, [{ name: "SAVE", orders: 1, sales: 500, discount: 50 }]);
    assert.equal(trend.length, 7);
    assert.deepEqual(trend.slice(-2).map((point) => [point.label, point.sales]), [["27 Dec", 500], ["28 Dec", 250]]);
  });

  it("starts the day at midnight in India", async () => {
    await seed();
    const { buildAnalyticsReport } = await import("@/lib/analytics-report");
    const { sales, trend } = await buildAnalyticsReport(db, "today", now);
    assert.equal(sales.current.orders, 1);
    assert.deepEqual(trend.map((point) => [point.label, point.orders]), [["00:00", 1], ["01:00", 0]]);
  });

  it("uses whole months for 12 months, also around 29 February", async () => {
    const { buildAnalyticsReport, getPeriods } = await import("@/lib/analytics-report");
    const { trend } = await buildAnalyticsReport(db, "12m", now);
    assert.deepEqual([trend.length, trend[0].label, trend[11].label], [12, "Jan 2026", "Dec 2026"]);
    const leap = getPeriods("12m", new Date("2028-02-29T10:00:00Z"));
    assert.equal(leap.previous.end.toISOString(), "2027-02-28T10:00:00.000Z");
  });

  it("reports visits, and ignores products that do not exist", async () => {
    await seed();
    const visit = (visitorId: string, pages: string[], steps: string[], cart: string[] = []) => ({
      _id: new ObjectId().toString() as never,
      visitorId, pages, steps, cart,
      source: "Google",
      device: "mobile",
      startedAt: new Date("2026-12-27T19:00:00Z"),
    });
    await db.collection("visits").insertMany([
      visit("a", ["/", "/products/red-mug", "/products/red-mug"], ["product", "cart"], ["red-mug"]),
      visit("a", ["/products/fake"], ["product"]),
      visit("b", ["/"], []),
    ]);
    const { buildAnalyticsReport } = await import("@/lib/analytics-report");
    const { visits: report, trend } = await buildAnalyticsReport(db, "30d", now);
    assert.deepEqual(report.current, {
      visits: 3,
      visitors: 2,
      pageViews: 5,
      steps: { product: 2, cart: 1, checkout: 0, order: 0 },
    });
    assert.deepEqual(report.products, [{ slug: "red-mug", name: "Red Mug", views: 1, carts: 1 }]);
    assert.deepEqual(report.sources, [{ name: "Google", visits: 3 }]);
    assert.equal(trend.at(-1)!.visits, 3);
  });

  it("is for admins only, and works for an empty shop", async () => {
    const { GET } = await import("@/app/api/v1/admin/analytics/route");
    const get = async (query: string, cookie = "") =>
      GET(new NextRequest(`http://localhost:3000/api/v1/admin/analytics${query}`, { headers: { cookie } }));
    assert.equal((await get("")).status, 401);
    const cookie = `admin-token=${await createTestAdminToken()}`;
    assert.equal((await get("?range=5y", cookie)).status, 400);
    const response = await get("?range=90d", cookie);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).sales.current.orders, 0);
  });

  it("exports a file that cannot run formulas in Excel", async () => {
    const { buildAnalyticsReport } = await import("@/lib/analytics-report");
    const { reportToCsv } = await import("@/components/admin/analytics/export-csv");
    await db.collection("orders").insertOne(
      order("2026-12-27T19:00:00Z", asha, { shippingAddress: { city: '=HYPERLINK("x")' } })
    );
    const csv = reportToCsv(await buildAnalyticsReport(db, "7d", now));
    assert.match(csv, /"'=hyperlink\(""x""\)"/i);
  });
});

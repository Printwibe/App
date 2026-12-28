import type { Db, Document, ObjectId } from "mongodb";
import { VISIT_STEPS, type VisitStep } from "@/lib/visits";

export const ANALYTICS_RANGES = ["today", "7d", "30d", "90d", "12m"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

interface Period {
  start: Date;
  end: Date;
}

interface SalesTotals {
  sales: number;
  paid: number;
  orders: number;
  items: number;
  discount: number;
  customers: number;
}

interface VisitTotals {
  visits: number;
  visitors: number;
  pageViews: number;
  steps: Record<VisitStep, number>;
}

interface NamedTotal {
  name: string;
  orders: number;
  sales: number;
}

export interface AnalyticsReport {
  range: AnalyticsRange;
  createdAt: string;
  sales: {
    current: SalesTotals;
    previous: SalesTotals;
    cancelledOrders: number;
    newCustomers: number;
    returningCustomers: number;
    products: Array<{ slug: string | null; name: string; quantity: number; sales: number }>;
    categories: Array<{ name: string; quantity: number; sales: number }>;
    printed: { customized: number; plain: number };
    statuses: Array<{ name: string; orders: number }>;
    payments: NamedTotal[];
    promoCodes: Array<NamedTotal & { discount: number }>;
    cities: NamedTotal[];
  };
  visits: {
    current: VisitTotals;
    previous: VisitTotals;
    sources: Array<{ name: string; visits: number }>;
    devices: Array<{ name: string; visits: number }>;
    products: Array<{ slug: string; name: string; views: number; carts: number }>;
  };
  trend: Array<{ label: string; sales: number; orders: number; visits: number }>;
}

const DAY = 86_400_000;
/** India has one time zone and no summer time. */
const IST = 5.5 * 3_600_000;
const TOP = 10;

const RANGE_DAYS = { today: 1, "7d": 7, "30d": 30, "90d": 90 };

/** The chosen period and the same stretch of time before it, in Indian time. */
export function getPeriods(range: AnalyticsRange, now: Date): { current: Period; previous: Period } {
  const local = new Date(now.getTime() + IST);
  if (range === "12m") {
    const year = local.getUTCFullYear();
    const month = local.getUTCMonth();
    const lastDay = new Date(Date.UTC(year - 1, month + 1, 0)).getUTCDate();
    const previousEnd = new Date(local);
    previousEnd.setUTCFullYear(year - 1, month, Math.min(local.getUTCDate(), lastDay));
    return {
      current: { start: new Date(Date.UTC(year, month - 11, 1) - IST), end: now },
      previous: {
        start: new Date(Date.UTC(year - 1, month - 11, 1) - IST),
        end: new Date(previousEnd.getTime() - IST),
      },
    };
  }
  const days = RANGE_DAYS[range];
  const midnight = Math.floor(local.getTime() / DAY) * DAY - IST;
  const start = midnight - (days - 1) * DAY;
  return {
    current: { start: new Date(start), end: now },
    previous: { start: new Date(start - days * DAY), end: new Date(now.getTime() - days * DAY) },
  };
}

/** Every hour, day or month of the period, so that quiet days show as zero. */
function getBuckets(range: AnalyticsRange, { start, end }: Period) {
  const buckets: Array<{ key: string; label: string }> = [];
  const local = (time: number) => new Date(time + IST);
  const format = (time: number, options: Intl.DateTimeFormatOptions) =>
    new Date(time).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...options });
  if (range === "12m") {
    const first = local(start.getTime());
    for (let i = 0; i < 12; i++) {
      const time = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1) - IST;
      buckets.push({
        key: local(time).toISOString().slice(0, 7),
        label: format(time, { month: "short", year: "numeric" }),
      });
    }
    return { buckets, dateFormat: "%Y-%m" };
  }
  const step = range === "today" ? 3_600_000 : DAY;
  for (let time = start.getTime(); time <= end.getTime(); time += step) {
    const iso = local(time).toISOString();
    buckets.push(
      range === "today"
        ? { key: iso.slice(0, 13), label: `${iso.slice(11, 13)}:00` }
        : { key: iso.slice(0, 10), label: format(time, { day: "numeric", month: "short" }) }
    );
  }
  return { buckets, dateFormat: range === "today" ? "%Y-%m-%dT%H" : "%Y-%m-%d" };
}

const within = (field: string, { start, end }: Period) => ({ [field]: { $gte: start, $lte: end } });
const bucketKey = (field: string, format: string) => ({
  $dateToString: { date: `$${field}`, format, timezone: "+05:30" },
});
/** Cancelled orders and failed payments are not sales. */
const REAL_ORDER = { orderStatus: { $ne: "cancelled" }, paymentStatus: { $ne: "failed" } };
const money = (value: unknown) => Math.round(Number(value ?? 0) * 100) / 100;
const titleCase = (text: string) => text.replace(/(^|[\s-])\S/g, (letter) => letter.toUpperCase());

function salesTotals(period: Period): Document[] {
  return [
    { $match: { ...within("createdAt", period), ...REAL_ORDER } },
    {
      $group: {
        _id: null,
        sales: { $sum: "$total" },
        paid: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } },
        discount: { $sum: "$discount" },
        orders: { $sum: 1 },
        items: { $sum: { $sum: "$items.quantity" } },
        customers: { $addToSet: "$userId" },
      },
    },
    { $set: { customers: { $size: "$customers" } } },
  ];
}

function groupOrders(by: unknown, extra: Document = {}): Document[] {
  return [
    { $group: { _id: by, orders: { $sum: 1 }, sales: { $sum: "$total" }, ...extra } },
    { $match: { _id: { $nin: [null, ""] } } },
    { $sort: { sales: -1, _id: 1 } },
    { $limit: TOP },
  ];
}

function visitTotals(period: Period): Document[] {
  return [
    { $match: within("startedAt", period) },
    {
      $group: {
        _id: null,
        visits: { $sum: 1 },
        visitors: { $addToSet: "$visitorId" },
        pageViews: { $sum: { $size: "$pages" } },
        ...Object.fromEntries(
          VISIT_STEPS.map((step) => [step, { $sum: { $cond: [{ $in: [step, "$steps"] }, 1, 0] } }])
        ),
      },
    },
    { $set: { visitors: { $size: "$visitors" } } },
  ];
}

const toSalesTotals = (row: Document = {}): SalesTotals => ({
  sales: money(row.sales),
  paid: money(row.paid),
  discount: money(row.discount),
  orders: row.orders ?? 0,
  items: row.items ?? 0,
  customers: row.customers ?? 0,
});

const toVisitTotals = (row: Document = {}): VisitTotals => ({
  visits: row.visits ?? 0,
  visitors: row.visitors ?? 0,
  pageViews: row.pageViews ?? 0,
  steps: Object.fromEntries(VISIT_STEPS.map((step) => [step, row[step] ?? 0])) as Record<
    VisitStep,
    number
  >,
});

const toNamed = (row: Document): NamedTotal => ({
  name: String(row._id),
  orders: row.orders,
  sales: money(row.sales),
});

/** Everything on the analytics page, in one go, so the page needs a single request. */
export async function buildAnalyticsReport(
  db: Db,
  range: AnalyticsRange,
  now = new Date()
): Promise<AnalyticsReport> {
  const { current, previous } = getPeriods(range, now);
  const { buckets, dateFormat } = getBuckets(range, current);
  const inPeriod = { $match: within("createdAt", current) };
  const real = { $match: REAL_ORDER };

  const [[orders], customers, [visits], categories] = await Promise.all([
    db
      .collection("orders")
      .aggregate([
        { $match: { createdAt: { $gte: previous.start, $lte: current.end } } },
        {
          $facet: {
            current: salesTotals(current),
            previous: salesTotals(previous),
            trend: [
              inPeriod,
              real,
              {
                $group: {
                  _id: bucketKey("createdAt", dateFormat),
                  sales: { $sum: "$total" },
                  orders: { $sum: 1 },
                },
              },
            ],
            products: [
              inPeriod,
              real,
              { $unwind: "$items" },
              {
                $group: {
                  _id: "$items.productId",
                  name: { $last: "$items.name" },
                  quantity: { $sum: "$items.quantity" },
                  customized: { $sum: { $cond: ["$items.isCustomized", "$items.quantity", 0] } },
                  sales: {
                    $sum: {
                      $ifNull: [
                        "$items.itemTotal",
                        { $multiply: ["$items.unitPrice", "$items.quantity"] },
                      ],
                    },
                  },
                },
              },
              { $sort: { sales: -1, _id: 1 } },
            ],
            statuses: [
              inPeriod,
              { $group: { _id: "$orderStatus", orders: { $sum: 1 } } },
              { $sort: { orders: -1, _id: 1 } },
            ],
            payments: [inPeriod, real, ...groupOrders("$paymentMethod")],
            promoCodes: [
              inPeriod,
              real,
              ...groupOrders("$promoCode", { discount: { $sum: "$discount" } }),
            ],
            // Customers type the city, so "pune " and "Pune" are the same place.
            cities: [
              inPeriod,
              real,
              ...groupOrders({
                $toLower: { $trim: { input: { $ifNull: ["$shippingAddress.city", ""] } } },
              }),
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection("orders")
      .aggregate([
        { $match: { createdAt: { $lte: current.end }, ...REAL_ORDER } },
        { $group: { _id: "$userId", first: { $min: "$createdAt" }, last: { $max: "$createdAt" } } },
        { $match: { last: { $gte: current.start } } },
        {
          $group: {
            _id: null,
            fresh: { $sum: { $cond: [{ $gte: ["$first", current.start] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db
      .collection("visits")
      .aggregate([
        { $match: { startedAt: { $gte: previous.start, $lte: current.end } } },
        {
          $facet: {
            current: visitTotals(current),
            previous: visitTotals(previous),
            trend: [
              { $match: within("startedAt", current) },
              { $group: { _id: bucketKey("startedAt", dateFormat), visits: { $sum: 1 } } },
            ],
            sources: [
              { $match: within("startedAt", current) },
              { $group: { _id: "$source", visits: { $sum: 1 } } },
              { $sort: { visits: -1, _id: 1 } },
              { $limit: TOP },
            ],
            devices: [
              { $match: within("startedAt", current) },
              { $group: { _id: "$device", visits: { $sum: 1 } } },
              { $sort: { visits: -1, _id: 1 } },
            ],
            // A product counts once per visit, however often its page was opened.
            views: [
              { $match: within("startedAt", current) },
              { $project: { page: { $setUnion: ["$pages", []] } } },
              { $unwind: "$page" },
              { $match: { page: { $regex: "^/products/[^/]+$" } } },
              { $group: { _id: "$page", views: { $sum: 1 } } },
              { $sort: { views: -1, _id: 1 } },
              { $limit: 50 },
            ],
            carts: [
              { $match: within("startedAt", current) },
              { $unwind: "$cart" },
              { $group: { _id: "$cart", carts: { $sum: 1 } } },
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection("categories")
      .find({}, { projection: { name: 1, slug: 1 } })
      .toArray(),
  ]);

  const views = (visits.views as Document[]).map((row) => ({
    slug: String(row._id).slice("/products/".length),
    views: row.views as number,
  }));
  const sold = orders.products as Document[];
  const products = await db
    .collection("products")
    .find(
      {
        $or: [
          { _id: { $in: sold.map((row) => row._id as ObjectId) } },
          { slug: { $in: views.map((view) => view.slug) } },
        ],
      },
      { projection: { name: 1, slug: 1, category: 1, categoryId: 1 } }
    )
    .toArray();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  const bySlug = new Map(products.map((product) => [String(product.slug), product]));
  const categoryName = new Map(
    categories.flatMap((category) => [
      [String(category._id), String(category.name)],
      [String(category.slug), String(category.name)],
    ])
  );

  const perCategory = new Map<string, { name: string; quantity: number; sales: number }>();
  let customized = 0;
  let quantity = 0;
  for (const row of sold) {
    const product = byId.get(String(row._id));
    const name =
      categoryName.get(String(product?.categoryId)) ??
      categoryName.get(String(product?.category)) ??
      "Other";
    const entry = perCategory.get(name) ?? { name, quantity: 0, sales: 0 };
    entry.quantity += row.quantity;
    entry.sales = money(entry.sales + row.sales);
    perCategory.set(name, entry);
    customized += row.customized;
    quantity += row.quantity;
  }

  const salesBy = new Map((orders.trend as Document[]).map((row) => [row._id, row]));
  const visitsBy = new Map((visits.trend as Document[]).map((row) => [row._id, row.visits]));
  const cartsBy = new Map((visits.carts as Document[]).map((row) => [row._id, row.carts]));
  const newCustomers = customers[0]?.fresh ?? 0;

  return {
    range,
    createdAt: now.toISOString(),
    sales: {
      current: toSalesTotals(orders.current[0]),
      previous: toSalesTotals(orders.previous[0]),
      cancelledOrders:
        (orders.statuses as Document[]).find((row) => row._id === "cancelled")?.orders ?? 0,
      newCustomers,
      returningCustomers: (customers[0]?.total ?? 0) - newCustomers,
      products: sold.slice(0, TOP).map((row) => {
        const product = byId.get(String(row._id));
        return {
          slug: product ? String(product.slug) : null,
          name: String(product?.name ?? row.name ?? "Deleted product"),
          quantity: row.quantity,
          sales: money(row.sales),
        };
      }),
      categories: [...perCategory.values()].sort((a, b) => b.sales - a.sales).slice(0, TOP),
      printed: { customized, plain: quantity - customized },
      statuses: (orders.statuses as Document[]).map((row) => ({
        name: String(row._id ?? "pending"),
        orders: row.orders,
      })),
      payments: orders.payments.map(toNamed),
      promoCodes: orders.promoCodes.map((row: Document) => ({
        ...toNamed(row),
        discount: money(row.discount),
      })),
      cities: orders.cities.map((row: Document) => ({
        ...toNamed(row),
        name: titleCase(String(row._id)),
      })),
    },
    visits: {
      current: toVisitTotals(visits.current[0]),
      previous: toVisitTotals(visits.previous[0]),
      sources: visits.sources.map((row: Document) => ({ name: String(row._id), visits: row.visits })),
      devices: visits.devices.map((row: Document) => ({ name: String(row._id), visits: row.visits })),
      // Links that match no product are left out, because anyone can send them.
      products: views
        .filter((view) => bySlug.has(view.slug))
        .slice(0, TOP)
        .map((view) => ({
          ...view,
          name: String(bySlug.get(view.slug)!.name),
          carts: cartsBy.get(view.slug) ?? 0,
        })),
    },
    trend: buckets.map(({ key, label }) => ({
      label,
      sales: money(salesBy.get(key)?.sales),
      orders: salesBy.get(key)?.orders ?? 0,
      visits: visitsBy.get(key) ?? 0,
    })),
  };
}

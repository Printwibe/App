import type { AnalyticsReport } from "@/lib/analytics-report";
import { formatCount, formatMoney, percent } from "./format";
import { BarList, Card, StatTile } from "./parts";
import { TrendChart } from "./trend-chart";

const PAYMENT_NAMES: Record<string, string> = {
  razorpay: "Online (Razorpay)",
  cod: "Cash on Delivery",
  manual_upi: "Manual UPI (old)",
  manual_qr: "Manual QR (old)",
};
const NO_ORDERS = "No orders in this period.";
const plural = (count: number, word: string) =>
  `${formatCount(count)} ${word}${count === 1 ? "" : "s"}`;
/** These bars show orders, so the list is in that order too. */
const byOrders = <T extends { orders: number }>(rows: T[]) =>
  [...rows].sort((a, b) => b.orders - a.orders);

export function SalesSection({ report: { sales, trend } }: { report: AnalyticsReport }) {
  const { current, previous } = sales;
  const average = (totals: typeof current) => (totals.orders ? totals.sales / totals.orders : 0);
  const printed = sales.printed.customized + sales.printed.plain;
  const allOrders = current.orders + sales.cancelledOrders;

  return (
    <section aria-label="Sales" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0f2744]">Sales</h2>
        <p className="text-xs text-[#64748b]">Cancelled orders and failed payments are not counted.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          label="Total sales"
          value={formatMoney(current.sales)}
          hint={`${formatMoney(current.paid)} already paid`}
          now={current.sales}
          before={previous.sales}
        />
        <StatTile
          label="Orders"
          value={formatCount(current.orders)}
          hint={`${sales.cancelledOrders} cancelled (${percent(sales.cancelledOrders, allOrders)})`}
          now={current.orders}
          before={previous.orders}
        />
        <StatTile
          label="Average order"
          value={formatMoney(Math.round(average(current)))}
          hint={`${plural(current.items, "item")} sold`}
          now={average(current)}
          before={average(previous)}
        />
        <StatTile
          label="Customers who ordered"
          value={formatCount(current.customers)}
          hint={`${sales.newCustomers} new, ${sales.returningCustomers} returning`}
          now={current.customers}
          before={previous.customers}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Sales over time">
          <TrendChart
            title="Sales over time"
            points={trend.map(({ label, sales: value }) => ({ label, value }))}
            format={formatMoney}
            prefix="₹"
          />
        </Card>
        <Card title="Orders over time">
          <TrendChart
            title="Orders over time"
            points={trend.map(({ label, orders: value }) => ({ label, value }))}
            format={(value) => plural(value, "order")}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Best-selling products" hint="Before discount and shipping">
          <BarList
            empty={NO_ORDERS}
            rows={sales.products.map((row) => ({
              name: row.name,
              value: row.sales,
              text: formatMoney(row.sales),
              note: `${formatCount(row.quantity)} sold`,
            }))}
          />
        </Card>
        <Card title="Categories" hint="Before discount and shipping">
          <BarList
            empty={NO_ORDERS}
            rows={sales.categories.map((row) => ({
              name: row.name,
              value: row.sales,
              text: formatMoney(row.sales),
              note: `${formatCount(row.quantity)} sold`,
            }))}
          />
          {printed > 0 && (
            <p className="mt-4 border-t border-[#e2e8f0] pt-3 text-sm text-[#475569]">
              {percent(sales.printed.customized, printed)} of items were custom printed.
            </p>
          )}
        </Card>
        <Card title="Cities">
          <BarList
            empty={NO_ORDERS}
            rows={byOrders(sales.cities).map((row) => ({
              name: row.name,
              value: row.orders,
              text: plural(row.orders, "order"),
              note: formatMoney(row.sales),
            }))}
          />
        </Card>
        <Card title="Order status" hint="All orders, also cancelled ones">
          <BarList
            empty={NO_ORDERS}
            rows={sales.statuses.map((row) => ({
              name: row.name.charAt(0).toUpperCase() + row.name.slice(1),
              value: row.orders,
              text: formatCount(row.orders),
            }))}
          />
        </Card>
        <Card title="Payment method">
          <BarList
            empty={NO_ORDERS}
            rows={byOrders(sales.payments).map((row) => ({
              name: PAYMENT_NAMES[row.name] ?? row.name,
              value: row.orders,
              text: plural(row.orders, "order"),
              note: formatMoney(row.sales),
            }))}
          />
        </Card>
        <Card title="Promo codes" hint={`${formatMoney(current.discount)} discount in total`}>
          <BarList
            empty="No promo codes used in this period."
            rows={byOrders(sales.promoCodes).map((row) => ({
              name: row.name,
              value: row.orders,
              text: plural(row.orders, "order"),
              note: `${formatMoney(row.discount)} discount, ${formatMoney(row.sales)} sales`,
            }))}
          />
        </Card>
      </div>
    </section>
  );
}

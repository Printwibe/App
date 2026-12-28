import type { AnalyticsReport } from "@/lib/analytics-report";
import { formatCount, percent } from "./format";
import { BarList, Card, StatTile } from "./parts";
import { TrendChart } from "./trend-chart";

const NO_VISITS = "No visits recorded in this period.";

export function VisitsSection({ report: { visits, trend } }: { report: AnalyticsReport }) {
  const { current, previous } = visits;
  const perVisit = (totals: typeof current) => (totals.visits ? totals.pageViews / totals.visits : 0);
  const orderRate = (totals: typeof current) =>
    totals.visits ? totals.steps.order / totals.visits : 0;
  const funnel = [
    { name: "Visited the shop", value: current.visits },
    { name: "Opened a product", value: current.steps.product },
    { name: "Added to cart", value: current.steps.cart },
    { name: "Opened checkout", value: current.steps.checkout },
    { name: "Placed an order", value: current.steps.order },
  ];

  return (
    <section aria-label="Visitors" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0f2744]">Visitors</h2>
        <p className="text-xs text-[#64748b]">
          Only people who accepted analytics cookies are counted, so the real numbers are higher.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          label="Visitors"
          value={formatCount(current.visitors)}
          now={current.visitors}
          before={previous.visitors}
        />
        <StatTile
          label="Visits"
          value={formatCount(current.visits)}
          now={current.visits}
          before={previous.visits}
        />
        <StatTile
          label="Pages per visit"
          value={perVisit(current).toFixed(1)}
          now={perVisit(current)}
          before={perVisit(previous)}
        />
        <StatTile
          label="Visits with an order"
          value={percent(current.steps.order, current.visits)}
          now={orderRate(current)}
          before={orderRate(previous)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Visits over time">
          <TrendChart
            title="Visits over time"
            points={trend.map(({ label, visits: value }) => ({ label, value }))}
            format={(value) => `${formatCount(value)} visit${value === 1 ? "" : "s"}`}
          />
        </Card>
        <Card title="From visit to order" hint="Share of all visits that reached each step">
          <BarList
            empty={NO_VISITS}
            rows={
              current.visits === 0
                ? []
                : funnel.map((step) => ({
                    name: step.name,
                    value: step.value,
                    text: formatCount(step.value),
                    note: percent(step.value, current.visits),
                  }))
            }
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Most viewed products" hint="Counted once per visit">
          <BarList
            empty={NO_VISITS}
            rows={visits.products.map((row) => ({
              name: row.name,
              value: row.views,
              text: `${formatCount(row.views)} view${row.views === 1 ? "" : "s"}`,
              note: `${formatCount(row.carts)} added to cart`,
            }))}
          />
        </Card>
        <Card title="Where visitors come from">
          <BarList
            empty={NO_VISITS}
            rows={visits.sources.map((row) => ({
              name: row.name,
              value: row.visits,
              text: formatCount(row.visits),
              note: percent(row.visits, current.visits),
            }))}
          />
        </Card>
        <Card title="Devices">
          <BarList
            empty={NO_VISITS}
            rows={visits.devices.map((row) => ({
              name: row.name.charAt(0).toUpperCase() + row.name.slice(1),
              value: row.visits,
              text: formatCount(row.visits),
              note: percent(row.visits, current.visits),
            }))}
          />
        </Card>
      </div>
    </section>
  );
}

import type { AnalyticsReport } from "@/lib/analytics-report";

/** Quotes a value. A leading = + - or @ could run as a formula in Excel, so it is defused. */
function cell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function reportToCsv({ sales, visits, trend }: AnalyticsReport): string {
  const rows: Array<Array<string | number>> = [
    ["Period", "Sales (INR)", "Orders", "Visits"],
    ...trend.map((point) => [point.label, point.sales, point.orders, point.visits]),
    [],
    ["Product", "Sold", "Sales (INR)"],
    ...sales.products.map((row) => [row.name, row.quantity, row.sales]),
    [],
    ["Category", "Sold", "Sales (INR)"],
    ...sales.categories.map((row) => [row.name, row.quantity, row.sales]),
    [],
    ["City", "Orders", "Sales (INR)"],
    ...sales.cities.map((row) => [row.name, row.orders, row.sales]),
    [],
    ["Visits from", "Visits"],
    ...visits.sources.map((row) => [row.name, row.visits]),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

/** Made from the numbers already on the page, so it needs no request. */
export function downloadCsv(report: AnalyticsReport): void {
  // The mark at the start tells Excel that the file is UTF-8.
  const file = new Blob(["\uFEFF", reportToCsv(report)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `printwibe-analytics-${report.range}-${report.createdAt.slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

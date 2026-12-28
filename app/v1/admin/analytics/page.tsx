"use client";

import { useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { downloadCsv } from "@/components/admin/analytics/export-csv";
import { SalesSection } from "@/components/admin/analytics/sales-section";
import { useAnalytics } from "@/components/admin/analytics/use-analytics";
import { VisitsSection } from "@/components/admin/analytics/visits-section";
import { Button } from "@/components/ui/button";
import type { AnalyticsRange } from "@/lib/analytics-report";

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "12m", label: "12 months" },
];

export default function AdminAnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const { report, loading, error, refresh } = useAnalytics(range);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">Analytics</h1>
          <p className="mt-1 text-sm text-[#475569]">
            {report
              ? `Updated at ${new Date(report.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Press Refresh for the newest numbers.`
              : "Sales, customers and visitors of your shop."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={refresh}
            disabled={loading}
            className="border-[#e2e8f0] bg-white text-[#0f2744]"
          >
            <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={() => report && downloadCsv(report)}
            disabled={!report || loading}
            className="border-[#e2e8f0] bg-white text-[#0f2744]"
          >
            <Download className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Period"
        className="flex max-w-full gap-1 overflow-x-auto rounded-lg border border-[#e2e8f0] bg-white p-1 sm:w-fit"
      >
        {RANGES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={range === value}
            onClick={() => setRange(value)}
            className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              range === value ? "bg-[#0f2744] text-white" : "text-[#475569] hover:bg-[#f1f5f9]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          Could not load the analytics. Please press Refresh.
        </div>
      )}

      {report ? (
        <div className={`space-y-8 transition-opacity ${loading || error ? "opacity-50" : ""}`}>
          <SalesSection report={report} />
          <VisitsSection report={report} />
        </div>
      ) : (
        loading && (
          <div className="flex justify-center py-24">
            <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
          </div>
        )
      )}
    </div>
  );
}

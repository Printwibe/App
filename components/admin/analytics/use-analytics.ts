import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalyticsRange, AnalyticsReport } from "@/lib/analytics-report";

const KEEP_MS = 5 * 60_000;
/** Kept while the admin stays in the panel, so switching back needs no request. */
const saved = new Map<AnalyticsRange, AnalyticsReport>();

/** Loads the report when the page opens or the period changes. It never repeats by itself. */
export function useAnalytics(range: AnalyticsRange) {
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const newest = useRef(0);

  const load = useCallback(async (wanted: AnalyticsRange, fresh: boolean) => {
    const request = ++newest.current;
    setError(false);
    const known = saved.get(wanted);
    if (!fresh && known && Date.now() - Date.parse(known.createdAt) < KEEP_MS) {
      setReport(known);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/admin/analytics?range=${wanted}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Analytics request failed");
      const data = (await response.json()) as AnalyticsReport;
      saved.set(wanted, data);
      // A slow answer for an earlier choice must not replace the current one.
      if (request === newest.current) setReport(data);
    } catch {
      if (request === newest.current) setError(true);
    } finally {
      if (request === newest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range, false);
  }, [load, range]);

  return { report, loading, error, refresh: () => void load(range, true) };
}

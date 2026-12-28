import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export function Card({
  title,
  hint,
  action,
  className = "",
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-[#e2e8f0] bg-white p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-[#64748b]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One number, with the change against the same time before. */
export function StatTile({
  label,
  value,
  hint,
  now,
  before,
}: {
  label: string;
  value: string;
  hint?: string;
  now: number;
  before: number;
}) {
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className="min-w-0 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
      <p className="text-sm font-medium text-[#475569]">{label}</p>
      <p className="mt-1.5 truncate text-xl font-bold sm:text-2xl tracking-tight text-[#0f2744]">{value}</p>
      <p className="mt-1.5 flex items-center gap-1 text-xs text-[#64748b]">
        {change === null ? (
          "Nothing to compare yet"
        ) : change === 0 ? (
          "Same as previous period"
        ) : (
          <>
            <span
              className={`inline-flex items-center font-semibold ${change > 0 ? "text-emerald-700" : "text-rose-700"}`}
            >
              {change > 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-label="Up" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-label="Down" />
              )}
              {Math.abs(change)}%
            </span>
            <span className="truncate">vs previous period</span>
          </>
        )}
      </p>
      {hint && <p className="mt-1 text-xs text-[#64748b]">{hint}</p>}
    </div>
  );
}

export interface BarRow {
  name: string;
  value: number;
  text: string;
  note?: string;
}

/** Ranked bars. Name and value are printed, so nothing depends on hovering. */
export function BarList({ rows, empty }: { rows: BarRow[]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-[#64748b]">{empty}</p>;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((row, i) => (
        <li key={`${row.name}-${i}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-[#0f172a]" title={row.name}>
              {row.name}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[#0f2744]">{row.text}</span>
          </div>
          <div className="mt-1 h-2">
            <div
              className="h-full rounded-r bg-[#0369a1]"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
          {row.note && <p className="mt-1 text-xs text-[#64748b]">{row.note}</p>}
        </li>
      ))}
    </ul>
  );
}

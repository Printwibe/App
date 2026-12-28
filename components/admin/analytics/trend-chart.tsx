"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { formatShort } from "./format";

interface TrendChartProps {
  title: string;
  points: Array<{ label: string; value: number }>;
  format: (value: number) => string;
  /** Short text before the axis numbers, such as ₹. */
  prefix?: string;
}

const HEIGHT = 240;
const PAD = { top: 16, right: 16, bottom: 28, left: 52 };
const COLOR = "#0369a1";

/** Round axis steps, and whole numbers only, because nobody places half an order. */
function getTicks(max: number): number[] {
  const rough = Math.max(max, 1) / 4;
  const size = 10 ** Math.floor(Math.log10(rough));
  const nice = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough)!;
  const step = Math.max(1, nice);
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

export function TrendChart({ title, points, format, prefix = "" }: TrendChartProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (!boxRef.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  const ticks = getTicks(Math.max(0, ...points.map((point) => point.value)));
  const top = ticks[ticks.length - 1];
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const last = points.length - 1;
  const x = (i: number) => PAD.left + (last === 0 ? plotWidth / 2 : (i / last) * plotWidth);
  const y = (value: number) => PAD.top + plotHeight * (1 - value / top);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.value)}`).join("");
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotWidth / 72))));

  const moveTo = (event: PointerEvent<SVGSVGElement>) => {
    const left = event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left;
    const index = plotWidth > 0 ? Math.round((left / plotWidth) * last) : 0;
    setActive(Math.max(0, Math.min(last, index)));
  };
  const moveWithKeys = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((now) => Math.max(0, Math.min(last, (now ?? last) + step)));
  };

  const shown = active !== null && active <= last ? points[active] : null;

  return (
    <div>
      <div ref={boxRef} className="relative" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${title}. Use the left and right arrow keys to read each value.`}
            tabIndex={0}
            className="touch-pan-y rounded-lg focus-visible:outline-2 focus-visible:outline-[#009fe3]"
            onPointerMove={moveTo}
            onPointerDown={moveTo}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive((now) => now ?? last)}
            onBlur={() => setActive(null)}
            onKeyDown={moveWithKeys}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke={tick === 0 ? "#cbd5e1" : "#e2e8f0"}
                />
                <text
                  x={PAD.left - 8}
                  y={y(tick) + 4}
                  textAnchor="end"
                  className="fill-[#64748b] text-[11px] tabular-nums"
                >
                  {prefix}
                  {formatShort(tick)}
                </text>
              </g>
            ))}
            {points.map(
              (point, i) =>
                // Counted from the end, so the newest date always has its label.
                (last - i) % labelEvery === 0 && (
                  <text
                    key={point.label}
                    x={x(i)}
                    y={HEIGHT - 8}
                    textAnchor={i === last && last > 0 ? "end" : "middle"}
                    className="fill-[#64748b] text-[11px]"
                  >
                    {point.label}
                  </text>
                )
            )}
            <path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={COLOR} opacity={0.1} />
            <path d={line} fill="none" stroke={COLOR} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {active !== null && shown && (
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={y(0)} stroke="#94a3b8" />
            )}
            <circle
              cx={x(shown ? active! : last)}
              cy={y((shown ?? points[last]).value)}
              r={4.5}
              fill={COLOR}
              stroke="#ffffff"
              strokeWidth={2}
            />
          </svg>
        )}
        {active !== null && shown && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-center shadow-md"
            style={{ left: Math.max(60, Math.min(width - 60, x(active))) }}
          >
            <p className="text-sm font-semibold text-[#0f2744]">{format(shown.value)}</p>
            <p className="text-xs text-[#64748b]">{shown.label}</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-[#0369a1]">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-[#e2e8f0]">
          <table className="w-full">
            <tbody className="divide-y divide-[#e2e8f0]">
              {points.map((point) => (
                <tr key={point.label}>
                  <td className="px-3 py-1.5 text-[#475569]">{point.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-[#0f172a]">
                    {format(point.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

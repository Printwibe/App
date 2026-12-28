import { formatInr } from "@/lib/storefront";

export const formatCount = (value: number) => value.toLocaleString("en-IN");
export const formatMoney = (value: number) => formatInr(value);

/** Short axis labels in Indian units: 1.5K, 2L, 3Cr. */
export function formatShort(value: number): string {
  const units: Array<[number, string]> = [
    [10_000_000, "Cr"],
    [100_000, "L"],
    [1_000, "K"],
  ];
  const unit = units.find(([size]) => value >= size);
  return unit ? `${Number((value / unit[0]).toFixed(1))}${unit[1]}` : String(value);
}

export const percent = (part: number, whole: number) =>
  whole > 0 ? `${Number(((part / whole) * 100).toFixed(1))}%` : "—";

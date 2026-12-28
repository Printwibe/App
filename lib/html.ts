/** Escapes a value for safe use in HTML text and quoted attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Returns a copy of `value` with every string (and object key) HTML-escaped.
 * HTML template builders call this once on their input, so that no field can
 * be forgotten when a template changes. Dates, ObjectIds and numbers are kept.
 */
export function escapeHtmlDeep<T>(value: T): T {
  if (typeof value === "string") return escapeHtml(value) as T;
  if (Array.isArray(value)) return value.map((item) => escapeHtmlDeep(item)) as T;
  if (value !== null && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [escapeHtml(key), escapeHtmlDeep(item)])
    ) as T;
  }
  return value;
}

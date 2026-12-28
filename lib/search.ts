const MAX_SEARCH_LENGTH = 80;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 10_000;

/**
 * Case-insensitive "contains" filter for MongoDB. Special characters are
 * escaped, so nobody can send a pattern that keeps the database busy.
 */
export function containsText(text: string) {
  const escaped = text
    .trim()
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { $regex: escaped, $options: "i" };
}

function readNumber(value: string | null | undefined, fallback: number, max: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), max) : fallback;
}

/** Page and page size from the URL, kept inside safe limits. */
export function getPaging(params: URLSearchParams, defaultLimit = 20) {
  const page = readNumber(params.get("page"), 1, MAX_PAGE);
  const limit = readNumber(params.get("limit"), defaultLimit, MAX_PAGE_SIZE);
  return { page, limit, skip: (page - 1) * limit };
}

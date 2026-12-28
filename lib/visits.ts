import type { Db } from "mongodb";
import { z } from "zod";

/** Steps towards an order, in order. */
export const VISIT_STEPS = ["product", "cart", "checkout", "order"] as const;
export type VisitStep = (typeof VISIT_STEPS)[number];

/**
 * One visit to the shop by someone who accepted analytics cookies. It holds no
 * name, email, IP address or account, and deletes itself (see lib/indexes.ts).
 */
export interface Visit {
  _id: string; // Random visit number
  visitorId: string; // Random browser number
  startedAt: Date;
  lastSeenAt: Date;
  source: string;
  device: "mobile" | "tablet" | "desktop";
  pages: string[];
  cart: string[]; // Link names of the products that were added to the cart
  steps: VisitStep[];
}

const MAX_PAGES = 100;
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

export const visitSchema = z.object({
  pages: z.array(z.string().max(300)).max(50),
  cart: z.array(z.string().regex(SLUG)).max(50),
  referrer: z.string().max(200).default(""),
  utmSource: z.string().max(100).default(""),
});
export type VisitReport = z.infer<typeof visitSchema>;

const KNOWN_PAGES = new Set([
  "products", "cart", "checkout", "order-success", "bulk-quote", "contact", "login", "register",
  "forgot-password", "reset-password", "profile", "privacy", "terms", "shipping", "returns",
]);

/** Keeps only the page itself. Order numbers, search words and other details are dropped. */
export function cleanPage(raw: string): string | null {
  const [first = "", second, third] = raw.split(/[?#]/)[0].split("/").filter(Boolean);
  if (first === "") return "/";
  if (first === "v1" || first === "api") return null;
  if (!KNOWN_PAGES.has(first)) return "/other";
  if (first === "products" && second && SLUG.test(second)) {
    return third === "customize" ? `/products/${second}/customize` : `/products/${second}`;
  }
  return `/${first}`;
}

const SOURCES: Array<[RegExp, string]> = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)(instagram\.com|ig\.me)$|^(instagram|ig)$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^(facebook|fb)$/, "Facebook"],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^(whatsapp|wa)$/, "WhatsApp"],
  [/(^|\.)(youtube\.com|youtu\.be)$|^(youtube|yt)$/, "YouTube"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/^google$/, "Google"],
];

export function visitSource(referrer: string, utmSource: string, ownHost: string): string {
  const clean = (value: string) => value.toLowerCase().trim().replace(/^www\./, "");
  const source = clean(utmSource) || clean(referrer);
  if (!source || source === clean(ownHost)) return "Direct";
  const known = SOURCES.find(([pattern]) => pattern.test(source));
  if (known) return known[1];
  return /^[a-z0-9][a-z0-9._-]{0,59}$/.test(source) ? source : "Other";
}

export function visitDevice(userAgent: string): Visit["device"] {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return "tablet";
  return /Mobi|iPhone|Android/i.test(userAgent) ? "mobile" : "desktop";
}

export const isBot = (userAgent: string) =>
  !userAgent || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i.test(userAgent);

function stepsOf(pages: string[], cart: string[]): VisitStep[] {
  const steps: VisitStep[] = [];
  if (pages.some((page) => page.startsWith("/products/"))) steps.push("product");
  if (cart.length > 0) steps.push("cart");
  if (pages.includes("/checkout")) steps.push("checkout");
  if (pages.includes("/order-success")) steps.push("order");
  return steps;
}

export async function saveVisit(
  db: Db,
  visit: Pick<Visit, "_id" | "visitorId" | "source" | "device"> & { pages: string[]; cart: string[] }
): Promise<void> {
  const pages = visit.pages.map(cleanPage).filter((page): page is string => page !== null);
  if (pages.length === 0 && visit.cart.length === 0) return;
  const { _id, visitorId, source, device, cart } = visit;
  const now = new Date();
  await db.collection<Visit>("visits").updateOne(
    { _id },
    {
      $setOnInsert: { visitorId, source, device, startedAt: now },
      $set: { lastSeenAt: now },
      $push: { pages: { $each: pages, $slice: -MAX_PAGES } },
      $addToSet: { cart: { $each: cart }, steps: { $each: stepsOf(pages, cart) } },
    },
    { upsert: true }
  );
}

/** Removes everything we stored about a browser, when its owner says no. */
export async function forgetVisitor(db: Db, visitorId: string): Promise<void> {
  await db.collection<Visit>("visits").deleteMany({ visitorId });
}

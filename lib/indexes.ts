import type { CreateIndexesOptions, Db, IndexSpecification } from "mongodb";
import { VISIT_DATA_DAYS } from "@/lib/consent";

interface IndexRule {
  collection: string;
  key: Record<string, 1 | -1>;
  options?: CreateIndexesOptions;
}

/** Old records without the field are left alone, so they cannot block the rule. */
const unique = (collection: string, field: string, type = "string"): IndexRule => ({
  collection,
  key: { [field]: 1 },
  options: {
    name: `${field}_unique`,
    unique: true,
    partialFilterExpression: { [field]: { $type: type } },
  },
});

/** The database itself refuses duplicates, even when two requests arrive together. */
export const UNIQUE_RULES: IndexRule[] = [
  unique("users", "email"),
  unique("admins", "email"),
  unique("carts", "userId", "objectId"),
  unique("products", "slug"),
  unique("categories", "slug"),
  unique("promoCodes", "code"),
  // One payment can only ever pay for one order.
  unique("orders", "orderId"),
  unique("orders", "razorpayOrderId"),
  unique("orders", "razorpayPaymentId"),
];

/** Keeps the common lists fast when there are many records. */
const SEARCH_INDEXES: IndexRule[] = [
  { collection: "orders", key: { userId: 1, createdAt: -1 } },
  { collection: "orders", key: { orderStatus: 1, createdAt: -1 } },
  { collection: "orders", key: { createdAt: -1 } },
  { collection: "products", key: { isActive: 1, createdAt: -1 } },
  { collection: "products", key: { categoryId: 1, isActive: 1 } },
  { collection: "products", key: { category: 1, isActive: 1 } },
  { collection: "products", key: { "variants.sku": 1 } },
  { collection: "users", key: { createdAt: -1 } },
  { collection: "notifications", key: { createdAt: -1 } },
  { collection: "notifications", key: { isRead: 1 } },
  { collection: "bulkInquiries", key: { createdAt: -1 } },
  { collection: "contacts", key: { createdAt: -1 } },
  { collection: "password_resets", key: { tokenHash: 1 } },
  { collection: "visits", key: { visitorId: 1 } },
];

/** Records that delete themselves. */
const EXPIRY_INDEXES: IndexRule[] = [
  { collection: "rateLimits", key: { resetAt: 1 }, options: { expireAfterSeconds: 0 } },
  // Unfinished checkouts contain an address, so do not keep them forever.
  {
    collection: "checkoutSessions",
    key: { createdAt: 1 },
    options: { expireAfterSeconds: 60 * 60 * 24 * 30 },
  },
  {
    collection: "visits",
    key: { startedAt: 1 },
    options: { expireAfterSeconds: 60 * 60 * 24 * VISIT_DATA_DAYS },
  },
];

/** Creates every index and returns the ones that failed. Safe to run many times. */
export async function createIndexes(db: Db): Promise<string[]> {
  const failed: string[] = [];
  await Promise.all(
    [...UNIQUE_RULES, ...SEARCH_INDEXES, ...EXPIRY_INDEXES].map(
      async ({ collection, key, options }) => {
        try {
          await db.collection(collection).createIndex(key as IndexSpecification, options ?? {});
        } catch (error) {
          const name = `${collection}.${Object.keys(key).join("+")}`;
          failed.push(name);
          // Existing duplicates block a unique rule. The app still works, but this
          // must be fixed by hand. The message can hold an email, so log only the code.
          console.error(
            `Could not create database index ${name} (code ${(error as { code?: number }).code}). Run "npm run db:check".`
          );
        }
      }
    )
  );
  return failed;
}

let indexesReady: Promise<unknown> | null = null;

/** Creates the indexes the app relies on, once per server process. */
export async function ensureIndexes(db: Db): Promise<void> {
  indexesReady ??= createIndexes(db);
  await indexesReady;
}

/** True when the database refused a record because `field` is already taken. */
export function isDuplicate(error: unknown, field: string): boolean {
  const { code, keyPattern } = (error ?? {}) as {
    code?: number;
    keyPattern?: Record<string, unknown>;
  };
  return code === 11000 && Boolean(keyPattern && field in keyPattern);
}

import type { Db } from "mongodb";

let indexesReady: Promise<void> | null = null;

async function createIndexes(db: Db): Promise<void> {
  const jobs: Array<[string, () => Promise<unknown>]> = [
    [
      "rateLimits.resetAt",
      () => db.collection("rateLimits").createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 }),
    ],
    // One payment can only ever pay for one order.
    ...["orderId", "razorpayOrderId", "razorpayPaymentId"].map((field): (typeof jobs)[number] => [
      `orders.${field}`,
      () =>
        db.collection("orders").createIndex(
          { [field]: 1 },
          {
            name: `${field}_unique`,
            unique: true,
            partialFilterExpression: { [field]: { $type: "string" } },
          }
        ),
    ]),
    // Unfinished checkouts contain an address, so do not keep them forever.
    [
      "checkoutSessions.createdAt",
      () =>
        db
          .collection("checkoutSessions")
          .createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }),
    ],
  ];

  for (const [name, run] of jobs) {
    try {
      await run();
    } catch (error) {
      // Existing duplicate data can block a unique index. The app still works,
      // but this must be fixed by hand, so make it visible in the logs.
      console.error(`Could not create database index ${name}:`, error);
    }
  }
}

/** Creates the indexes the app relies on, once per server process. */
export function ensureIndexes(db: Db): Promise<void> {
  indexesReady ??= createIndexes(db);
  return indexesReady;
}

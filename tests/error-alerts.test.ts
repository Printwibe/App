import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb } from "./helpers";

let db: Db;

describe("Error alerts", () => {
  before(async () => {
    db = (await startTestDb()).db;
  });
  beforeEach(clearTestDb);
  after(stopTestDb);

  it("removes passwords, emails and keys from the text", async () => {
    const { cleanErrorText } = await import("@/lib/alerts");
    const text = cleanErrorText(
      `mongodb://user:pass1@db.example/x failed for asha@example.com with ${"a1".repeat(20)}`
    );
    assert.doesNotMatch(text, /pass1|asha@|a1a1a1/);
    assert.match(text, /db\.example/);
  });

  it("counts the same problem once an hour and never throws", async () => {
    const { reportError } = await import("@/lib/alerts");
    for (let i = 0; i < 3; i++) await reportError(new Error("boom"), "GET /x?token=secret");
    await reportError(undefined, "GET /y");
    const total = await db.collection<{ _id: string; count: number }>("rateLimits").findOne({
      _id: /^errorAlertTotal:/ as never,
    });
    assert.equal(total?.count, 2);
  });
});

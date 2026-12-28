import { MongoClient } from "mongodb"
import { config } from "dotenv"
import { createIndexes, UNIQUE_RULES } from "../lib/indexes"

config({ path: ".env.local" })
config()

/**
 * Finds duplicate records that would block the unique rules. Only reads, unless
 * it is started with --apply, which creates the missing indexes. It never
 * changes or deletes a record.
 */
async function main() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    console.error("MONGODB_URI is missing. Set it in .env.local first.")
    process.exit(1)
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 })
  try {
    const db = (await client.connect()).db("printwibe")
    let problems = 0

    for (const { collection, key, options } of UNIQUE_RULES) {
      const field = Object.keys(key)[0]
      const groups = await db
        .collection(collection)
        .aggregate<{ ids: unknown[] }>([
          { $match: options?.partialFilterExpression ?? {} },
          { $group: { _id: `$${field}`, ids: { $push: "$_id" } } },
          { $match: { "ids.1": { $exists: true } } },
        ])
        .toArray()
      problems += groups.length
      console.log(`${groups.length === 0 ? "OK " : "!! "} ${collection}.${field}: ${groups.length} duplicate value(s)`)
      // Only IDs are shown, because the values can be customer emails.
      for (const { ids } of groups) console.log(`      same ${field}: ${ids.map(String).join(", ")}`)
    }

    if (!process.argv.includes("--apply")) {
      console.log(
        problems === 0
          ? "\nNo duplicates. Nothing was changed."
          : "\nNothing was changed. Merge or remove these duplicates by hand, then run this again."
      )
      return
    }
    const failed = await createIndexes(db)
    console.log(failed.length === 0 ? "\nAll indexes are in place." : `\nNot created: ${failed.join(", ")}`)
    if (failed.length > 0) process.exitCode = 1
  } finally {
    await client.close()
  }
}

main().catch((error) => {
  console.error("Database check failed:", error instanceof Error ? error.name : "unknown error")
  process.exit(1)
})

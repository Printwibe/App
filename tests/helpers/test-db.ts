import { MongoMemoryServer } from "mongodb-memory-server";
import { ObjectId, type Db, type Document, type MongoClient } from "mongodb";

let mongod: MongoMemoryServer | null = null;
let testClient: MongoClient | null = null;
let testAdmins: Document[] = [];

/**
 * Sets deterministic test environment variables before any app module
 * (such as `lib/env.ts` or `lib/mongodb.ts`) is imported.
 */
export function applyTestEnv(mongoUri: string): void {
  process.env.MONGODB_URI = mongoUri;
  process.env.JWT_SECRET =
    process.env.JWT_SECRET ||
    "pw_test_customer_jwt_secret_key_0123456789abcdef";
  process.env.ADMIN_JWT_SECRET =
    process.env.ADMIN_JWT_SECRET ||
    "pw_test_admin_jwt_secret_key_fedcba9876543210";
  process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_mock_id";
  process.env.RAZORPAY_KEY_SECRET =
    process.env.RAZORPAY_KEY_SECRET || "rzp_test_mock_secret_0123456789";
  process.env.BLOB_READ_WRITE_TOKEN =
    process.env.BLOB_READ_WRITE_TOKEN || "vercel_blob_rw_test_mock_token";
  process.env.NEXT_PUBLIC_APP_URL =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  Object.assign(process.env, { NODE_ENV: "test" });
}

/**
 * Starts an isolated in-memory MongoDB server and configures test env vars.
 * Call this before dynamically importing API routes that import `@/lib/mongodb`.
 */
export async function startTestDb(): Promise<{ uri: string; db: Db }> {
  if (!mongod) {
    mongod = await MongoMemoryServer.create();
  }
  const uri = mongod.getUri();
  applyTestEnv(uri);

  const mongoModule = await import("@/lib/mongodb");
  testClient = await mongoModule.default;
  const db = await mongoModule.getDatabase();

  return { uri, db };
}

/**
 * Deletes all documents from every collection in the test database.
 */
export async function clearTestDb(): Promise<void> {
  if (!testClient) return;
  const db = testClient.db("printwibe");
  const collections = await db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
  if (testAdmins.length > 0) await db.collection("admins").insertMany(testAdmins);
}

/**
 * Creates an active admin and returns a session token for it.
 * The account survives `clearTestDb()`, so it can be created once in `before()`.
 */
export async function createTestAdminToken(): Promise<string> {
  const { getDatabase } = await import("@/lib/mongodb");
  const { generateAdminToken } = await import("@/lib/auth");
  const admin = {
    _id: new ObjectId(),
    name: "Test Admin",
    email: `admin-${testAdmins.length}@example.com`,
    role: "admin",
    status: "active",
  };
  testAdmins.push(admin);
  await (await getDatabase()).collection("admins").insertOne(admin);
  return generateAdminToken(admin._id.toHexString());
}

/**
 * Closes the shared MongoClient and stops the in-memory MongoDB server.
 */
export async function stopTestDb(): Promise<void> {
  if (testClient) {
    await testClient.close();
    testClient = null;
  }
  testAdmins = [];
  if (global._mongoClientPromise) {
    global._mongoClientPromise = undefined;
  }
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

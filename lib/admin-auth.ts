import type { NextRequest } from "next/server";
import { ObjectId, type WithId } from "mongodb";
import { verifyAdminToken } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import type { Admin } from "@/lib/types";

/**
 * Returns the signed-in admin, or null. The account is loaded on every request
 * so that deleting or disabling an admin takes effect immediately.
 */
export async function requireAdmin(request: NextRequest): Promise<WithId<Admin> | null> {
  const token = request.cookies.get("admin-token")?.value;
  const decoded = token ? verifyAdminToken(token) : null;
  if (!decoded || !ObjectId.isValid(decoded.adminId)) return null;

  const db = await getDatabase();
  const admin = await db
    .collection<Admin>("admins")
    .findOne({ _id: new ObjectId(decoded.adminId), status: "active" });
  if (!admin || (admin.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)) return null;
  return admin;
}

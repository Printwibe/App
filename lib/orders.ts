import { ObjectId, type Filter } from "mongodb";
import type { Order } from "@/lib/types";

export function buildOrderLookupQuery(id: string): Filter<Order> {
  return ObjectId.isValid(id)
    ? { $or: [{ _id: new ObjectId(id) }, { orderId: id }] }
    : { orderId: id };
}

import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/server/db";
import { MembershipModel } from "./models/membership.model";
import { WeddingModel } from "./models/wedding.model";

export type MyWedding = {
  id: string;
  slug: string;
  brideName: string;
  groomName: string;
  /** Calendar date of the ceremony (UTC midnight; format with timeZone "UTC"). */
  weddingDate: Date;
  /** Optional city or town. */
  city?: string;
  role: "admin" | "manager";
};

/**
 * For server pages: the user's wedding, or null. V1 allows one wedding per
 * account (FEAT-003), so the first membership is the only one.
 */
export async function getMyWedding(userId: string): Promise<MyWedding | null> {
  await connectDb();
  const membership = await MembershipModel.findOne(
    { userId: new Types.ObjectId(userId) },
    { weddingId: 1, role: 1 },
  ).lean();
  if (!membership) return null;

  const wedding = await WeddingModel.findOne(
    { _id: membership.weddingId, status: { $ne: "deleting" } },
    { slug: 1, brideName: 1, groomName: 1, weddingDate: 1, city: 1 },
  ).lean();
  if (!wedding) return null;

  return {
    id: wedding._id.toString(),
    slug: wedding.slug,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    city: wedding.city ?? undefined,
    role: membership.role,
  };
}

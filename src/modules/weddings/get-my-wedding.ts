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
 * account (FEAT-003), but a membership can outlive its wedding (a wedding
 * removed by hand, or one being deleted). So all the user's memberships are
 * read and the oldest one whose wedding still exists wins; otherwise a stale
 * membership would hide a real wedding and /welcome would loop back to
 * /onboarding (FEAT-004 QA F2).
 */
export async function getMyWedding(userId: string): Promise<MyWedding | null> {
  await connectDb();
  const memberships = await MembershipModel.find(
    { userId: new Types.ObjectId(userId) },
    { weddingId: 1, role: 1 },
  ).lean();
  if (memberships.length === 0) return null;

  const wedding = await WeddingModel.findOne(
    {
      _id: { $in: memberships.map((membership) => membership.weddingId) },
      status: { $ne: "deleting" },
    },
    { slug: 1, brideName: 1, groomName: 1, weddingDate: 1, city: 1 },
  )
    .sort({ _id: 1 })
    .lean();
  if (!wedding) return null;

  const membership = memberships.find((m) => m.weddingId.equals(wedding._id));
  if (!membership) return null;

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

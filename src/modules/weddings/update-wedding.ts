import "server-only";
import { Types, type UpdateQuery } from "mongoose";
import { connectDb } from "@/server/db";
import { AppError } from "@/server/errors";
import { MEMBER_ROLES, MembershipModel } from "./models/membership.model";
import { WeddingModel, type Wedding } from "./models/wedding.model";
import type { UpdateWeddingInput } from "./weddings.schemas";

export type UpdatedWedding = {
  id: string;
  slug: string;
  brideName: string;
  groomName: string;
  /** `YYYY-MM-DD`. */
  weddingDate: string;
  city?: string;
};

/** Same answer for "not a member" and "no such wedding": never reveal which. */
function forbidden() {
  return new AppError("FORBIDDEN", "You can't change this wedding.");
}

/**
 * FEAT-004: partial update of the couple's names, date and city.
 * - The caller must be a member (Admin or Manager) of **this** wedding; roles
 *   are read from `memberships` on every call, never from the session.
 * - Only the sent fields change. `city: null` removes the field (`$unset`).
 * - The slug is never touched: shared links keep working (slug edits come with Settings).
 */
export async function updateWedding(
  userId: string,
  weddingId: string,
  input: UpdateWeddingInput,
): Promise<UpdatedWedding> {
  await connectDb();
  const weddingObjectId = new Types.ObjectId(weddingId);

  const isMember = await MembershipModel.exists({
    weddingId: weddingObjectId,
    userId: new Types.ObjectId(userId),
    role: { $in: MEMBER_ROLES },
  });
  if (!isMember) throw forbidden();

  const set: Partial<Wedding> = {};
  if (input.brideName !== undefined) set.brideName = input.brideName;
  if (input.groomName !== undefined) set.groomName = input.groomName;
  if (input.weddingDate !== undefined) {
    set.weddingDate = new Date(`${input.weddingDate}T00:00:00Z`);
  }
  if (typeof input.city === "string") set.city = input.city;

  const update: UpdateQuery<Wedding> = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (input.city === null) update.$unset = { city: "" };

  const wedding = await WeddingModel.findOneAndUpdate(
    { _id: weddingObjectId, status: { $ne: "deleting" } },
    update,
    {
      returnDocument: "after",
      runValidators: true,
      projection: {
        slug: 1,
        brideName: 1,
        groomName: 1,
        weddingDate: 1,
        city: 1,
      },
    },
  ).lean();
  if (!wedding) throw forbidden();

  return {
    id: wedding._id.toString(),
    slug: wedding.slug,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate.toISOString().slice(0, 10),
    ...(wedding.city ? { city: wedding.city } : {}),
  };
}

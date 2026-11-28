import "server-only";
import { Types } from "mongoose";
import { connectDb, isDuplicateKeyError, withTransaction } from "@/server/db";
import { AppError } from "@/server/errors";
import { MembershipModel } from "./models/membership.model";
import { WeddingModel } from "./models/wedding.model";
import { buildSlug } from "./slug";
import type { CreateWeddingInput } from "./weddings.schemas";

/** `-2` … `-20`; past that something is wrong, not just a popular name. */
const MAX_SLUG_ATTEMPTS = 20;

export type CreatedWedding = {
  id: string;
  slug: string;
  status: "draft";
  role: "admin";
  isCreator: true;
};

function weddingExists() {
  return new AppError("WEDDING_EXISTS", "You already have a wedding.");
}

/**
 * FEAT-003: creates the wedding and the creator's Admin membership together
 * (Database Design §5). One wedding per account: checked up front for a clear
 * error, and guaranteed by the unique `createdBy` index even under races.
 */
export async function createWedding(
  userId: string,
  input: CreateWeddingInput,
): Promise<CreatedWedding> {
  await connectDb();
  const owner = new Types.ObjectId(userId);

  if (await WeddingModel.exists({ createdBy: owner })) throw weddingExists();

  for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt++) {
    const slug = buildSlug(
      input.brideName,
      input.groomName,
      input.weddingDate,
      attempt,
    );

    try {
      const weddingId = await withTransaction(async (session) => {
        const wedding = new WeddingModel({
          slug,
          brideName: input.brideName,
          groomName: input.groomName,
          weddingDate: new Date(`${input.weddingDate}T00:00:00Z`),
          city: input.city, // undefined → field not stored
          createdBy: owner,
        });
        await wedding.save({ session });
        await new MembershipModel({
          weddingId: wedding._id,
          userId: owner,
          role: "admin",
          isCreator: true,
        }).save({ session });
        return wedding._id;
      });

      return {
        id: weddingId.toString(),
        slug,
        status: "draft",
        role: "admin",
        isCreator: true,
      };
    } catch (error) {
      // A duplicate key aborts the transaction, so nothing was saved.
      if (isDuplicateKeyError(error, "createdBy")) throw weddingExists();
      if (isDuplicateKeyError(error, "slug")) continue; // try the next suffix
      throw error;
    }
  }

  throw new AppError("INTERNAL", "Could not find a free web address.");
}

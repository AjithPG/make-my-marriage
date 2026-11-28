import "server-only";
import {
  Schema,
  model,
  models,
  type InferSchemaType,
  type Model,
} from "mongoose";

export const MEMBER_ROLES = ["admin", "manager"] as const;

// Database Design §3.6. Roles live here, never in the session. `invitedBy`
// arrives with team invites (V2).
const membershipSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, required: true, enum: MEMBER_ROLES },
    /** Exactly one `true` per wedding: the user who created it. */
    isCreator: { type: Boolean, required: true, default: false },
  },
  { collection: "memberships", timestamps: true },
);

// Same indexes as migrations/20261121000000-wedding-indexes.js.
membershipSchema.index({ weddingId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1 });

export type Membership = InferSchemaType<typeof membershipSchema>;

export const MembershipModel: Model<Membership> =
  (models.Membership as Model<Membership> | undefined) ??
  model<Membership>("Membership", membershipSchema);

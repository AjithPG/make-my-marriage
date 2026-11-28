import "server-only";
import {
  Schema,
  model,
  models,
  type InferSchemaType,
  type Model,
} from "mongoose";

export const WEDDING_STATUSES = [
  "draft",
  "published",
  "unpublished",
  "deleting",
] as const;

// Editable site content (Database Design §3.5). Filled in by later features;
// starts empty and is stored as `{}` (minimize: false below).
const draftSchema = new Schema(
  {
    story: String,
    brideFamily: String,
    groomFamily: String,
    couplePhotoKey: String,
    contactNote: String,
  },
  { _id: false },
);

const previousSlugSchema = new Schema(
  { slug: { type: String, required: true }, redirectUntil: Date },
  { _id: false },
);

// Database Design §3.5 — only the fields onboarding needs. Publishing adds
// `published` / `publishedAt`; deleting adds `deletingAt`.
const weddingSchema = new Schema(
  {
    slug: {
      type: String,
      required: true,
      minlength: 3,
      maxlength: 80,
      match: /^[a-z0-9-]+$/,
    },
    previousSlugs: { type: [previousSlugSchema], default: [] },
    brideName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    groomName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    /** Calendar date of the main ceremony, stored as UTC midnight. */
    weddingDate: { type: Date, required: true },
    /** Optional city or town, shown to the couple (FEAT-003 AC-9). Not set when not given. */
    city: { type: String, trim: true, minlength: 1, maxlength: 60 },
    timeZone: { type: String, required: true, default: "Asia/Kolkata" },
    draft: { type: draftSchema, required: true, default: () => ({}) },
    status: {
      type: String,
      required: true,
      enum: WEDDING_STATUSES,
      default: "draft",
    },
    galleryVisible: { type: Boolean, required: true, default: false },
    searchIndexable: { type: Boolean, required: true, default: false },
    photoCount: { type: Number, required: true, default: 0, min: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "weddings", timestamps: true, minimize: false },
);

// Same indexes as migrations/20261121000000-wedding-indexes.js.
weddingSchema.index({ slug: 1 }, { unique: true });
// FEAT-003: one wedding per account in V1. Drop this index when V2 allows more.
weddingSchema.index({ createdBy: 1 }, { unique: true });

export type Wedding = InferSchemaType<typeof weddingSchema>;

export const WeddingModel: Model<Wedding> =
  (models.Wedding as Model<Wedding> | undefined) ??
  model<Wedding>("Wedding", weddingSchema);

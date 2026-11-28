// Shared by the wedding form (client), POST /api/weddings and
// PATCH /api/weddings/:weddingId.
// No `server-only` here and nothing but `zod` imported (CLAUDE.md exception).
//
// Each `error` is a stable key, not display text: the form looks it up under
// `Onboarding.errors` in messages/en.json.
import { z } from "zod";

export const COUPLE_NAME_MAX = 60;
export const WEDDING_CITY_MAX = 60;
export const WEDDING_YEARS_AHEAD = 3;
export const WEDDING_TIME_ZONE = "Asia/Kolkata";

export type WeddingErrorKey =
  | "nameRequired"
  | "nameTooLong"
  | "nameInvalid"
  | "dateRequired"
  | "dateInvalid"
  | "datePast"
  | "dateTooFar"
  | "cityTooLong"
  | "cityInvalid";

/** English letters first, then letters, spaces and . ' - ("D'Souza", "Mary-Ann"). */
const COUPLE_NAME_PATTERN = /^[A-Za-z][A-Za-z .'-]*$/;

const coupleName = z
  .string()
  .trim()
  .min(1, { error: "nameRequired" satisfies WeddingErrorKey, abort: true })
  .max(COUPLE_NAME_MAX, { error: "nameTooLong" satisfies WeddingErrorKey })
  .regex(COUPLE_NAME_PATTERN, {
    error: "nameInvalid" satisfies WeddingErrorKey,
  })
  .transform((name) => name.replace(/\s+/g, " "));

/**
 * Allowed wedding dates as `YYYY-MM-DD`: today (in India) up to the same day
 * three years ahead. Plain strings, so they compare correctly with < and >.
 */
export function weddingDateBounds(now: Date = new Date()) {
  const min = new Intl.DateTimeFormat("en-CA", {
    timeZone: WEDDING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const max = `${Number(min.slice(0, 4)) + WEDDING_YEARS_AHEAD}${min.slice(4)}`;
  return { min, max };
}

/** `YYYY-MM-DD` that is a real day (rejects 2027-02-30). */
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const weddingDate = z
  .string()
  .min(1, { error: "dateRequired" satisfies WeddingErrorKey, abort: true })
  .refine(isCalendarDate, {
    error: "dateInvalid" satisfies WeddingErrorKey,
    abort: true,
  })
  .refine((value) => value >= weddingDateBounds().min, {
    error: "datePast" satisfies WeddingErrorKey,
  })
  .refine((value) => value <= weddingDateBounds().max, {
    error: "dateTooFar" satisfies WeddingErrorKey,
  });

/** English letters first, then letters, spaces and . ' - , ("Kochi", "Kozhikode, Kerala"). */
const WEDDING_CITY_PATTERN = /^[A-Za-z][A-Za-z .,'-]*$/;

/** City rules shared by create and update; `""` (after trimming) is allowed here. */
const cityText = z
  .string()
  .trim()
  .max(WEDDING_CITY_MAX, { error: "cityTooLong" satisfies WeddingErrorKey })
  .refine((value) => value === "" || WEDDING_CITY_PATTERN.test(value), {
    error: "cityInvalid" satisfies WeddingErrorKey,
  });

const tidyCity = (value: string) => value.replace(/\s+/g, " ");

/**
 * Create: optional city or town. The form always sends the field, so an empty
 * or blank value means "not given" and becomes `undefined`.
 */
const weddingCity = cityText
  .transform((value) => (value === "" ? undefined : tidyCity(value)))
  .optional();

/** Update: an empty or blank value means "remove the city" and becomes `null`. */
const weddingCityUpdate = cityText
  .transform((value) => (value === "" ? null : tidyCity(value)))
  .optional();

/** Strict: unknown fields are rejected (API Design §2). */
export const createWeddingSchema = z.strictObject({
  brideName: coupleName,
  groomName: coupleName,
  weddingDate,
  city: weddingCity,
});

export type CreateWeddingInput = z.infer<typeof createWeddingSchema>;

/**
 * FEAT-004: the same field rules, each one optional. A field that isn't sent
 * isn't checked, so a wedding whose date has passed can still change its city.
 * The edit form uses this directly: `{}` there means "nothing changed".
 */
export const updateWeddingFieldsSchema = z.strictObject({
  brideName: coupleName.optional(),
  groomName: coupleName.optional(),
  weddingDate: weddingDate.optional(),
  city: weddingCityUpdate,
});

/** PATCH /api/weddings/:weddingId body: at least one field. */
export const updateWeddingSchema = updateWeddingFieldsSchema.refine(
  (input) => Object.values(input).some((value) => value !== undefined),
  { error: "noFields" },
);

export type UpdateWeddingInput = z.infer<typeof updateWeddingSchema>;

/** `:weddingId` in the path: a MongoDB ObjectId (24 hex characters). */
export const weddingIdParamsSchema = z.strictObject({
  weddingId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, { error: "weddingIdInvalid" }),
});

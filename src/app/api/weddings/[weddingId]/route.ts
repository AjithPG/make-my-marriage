import { updateWedding } from "@/modules/weddings/update-wedding";
import {
  updateWeddingSchema,
  weddingIdParamsSchema,
} from "@/modules/weddings/weddings.schemas";
import { handler, ok } from "@/server/http";

// API Design §3.2 / FEAT-004. Member (Admin or Manager); the membership check
// for this weddingId happens inside updateWedding() for now.
// Success: 200 { data: { id, slug, brideName, groomName, weddingDate, city? } }.
export const PATCH = handler(
  { auth: "user", params: weddingIdParamsSchema, body: updateWeddingSchema },
  async ({ user, params, body }) =>
    ok(await updateWedding(user.id, params.weddingId, body)),
);

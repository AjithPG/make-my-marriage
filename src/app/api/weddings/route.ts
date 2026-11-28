import { createWedding } from "@/modules/weddings/create-wedding";
import { createWeddingSchema } from "@/modules/weddings/weddings.schemas";
import { created, handler } from "@/server/http";

// API Design §3.2 / FEAT-003. Success: 201 { data: { id, slug, status, role, isCreator } }.
// 409 WEDDING_EXISTS when the user already has a wedding (one per account in V1).
export const POST = handler(
  { auth: "user", body: createWeddingSchema },
  async ({ user, body }) => created(await createWedding(user.id, body)),
);

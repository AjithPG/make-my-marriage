import "server-only";

/** Each name contributes at most 30 chars, so the slug stays under 80 even with a suffix. */
const NAME_PART_MAX = 30;

/** "Mary Ann" → "mary-ann", "D'Souza" → "d-souza". */
function slugPart(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, NAME_PART_MAX)
    .replace(/^-+|-+$/g, "");
}

/**
 * `bride-groom-YYYY-MM-DD` (PRD FR-6.1), lowercase `[a-z0-9-]`.
 * `attempt` 2, 3… adds `-2`, `-3`… when the plain slug is taken.
 */
export function buildSlug(
  brideName: string,
  groomName: string,
  weddingDate: string,
  attempt = 1,
): string {
  const base = `${slugPart(brideName)}-${slugPart(groomName)}-${weddingDate}`;
  return attempt === 1 ? base : `${base}-${attempt}`;
}

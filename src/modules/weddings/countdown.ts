import "server-only";
import { weddingDateBounds } from "./weddings.schemas";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * FEAT-004: whole days from today (in Asia/Kolkata) to the wedding's calendar
 * day. 0 = today, 1 = tomorrow, negative = already passed.
 * `weddingDate` is stored as UTC midnight of that day, so both sides are
 * compared as UTC midnights and the server's own time zone never matters.
 */
export function daysUntilWedding(weddingDate: Date, now: Date = new Date()) {
  const today = new Date(`${weddingDateBounds(now).min}T00:00:00Z`);
  return Math.round((weddingDate.getTime() - today.getTime()) / DAY_MS);
}

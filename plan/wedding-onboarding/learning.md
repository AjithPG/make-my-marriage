# Wedding Onboarding — What We Will Build

Status: built 2026-11-22 (D1–D10), waiting for manual check and QA.
Spec: [features/FEAT-003-wedding-onboarding.md](../../features/FEAT-003-wedding-onboarding.md) · Login notes: [../login/learning.md](../login/learning.md)

## Wedding, membership and slug (in brief)

- **Wedding** — one document in `weddings` holding the couple's names, date, optional city and web address. Everything later (guests, to-dos, photos) hangs off it.
- **Membership** — a row in `memberships` that links a user to a wedding with a role (`admin` for the creator). Roles live here, never in the session, so one user can have different roles in different weddings later.
- **Slug** — the wedding's web address part, like `anu-ajith-2027-02-14`. Built on the server so two couples can't pick the same one by accident.
- **Transaction** — the wedding and its membership are written together. If one write fails, neither is saved, so there is never a wedding without an Admin.

## Steps (in order)

1. ✅ Two new error codes: `UNAUTHENTICATED` (401) and `WEDDING_EXISTS` (409); `withTransaction()` in `src/server/db.ts`
2. ✅ `handler({ auth: "user" })` loads the logged-in user before the route runs (`ctx.user`)
3. ✅ `Wedding` and `Membership` models, plus migration `wedding-indexes` for their 4 indexes
4. ✅ Shared Zod schema `createWeddingSchema` (names, date range) and `buildSlug()`
5. ✅ `createWedding()` (transaction + slug retry) and `getMyWedding()`
6. ✅ `POST /api/weddings`
7. ✅ `/onboarding` page with the wedding form and `Onboarding` strings
8. ✅ `/welcome` redirects to `/onboarding` without a wedding, otherwise shows the wedding card
9. ✅ Typecheck and build pass
10. ✅ Optional wedding city: form field, `city` in the API and `weddings`, a City row on the card

## What happens when…

### …a new user opens `/welcome`

1. The page reads the `mm_session` cookie with `getSession()`. No session → `/login`.
2. `getMyWedding(userId)` finds no membership → `redirect("/onboarding")`.

### …the couple submits the wedding form

1. The browser checks the form with `createWeddingSchema` (the same schema the server uses). Errors show under each field and focus moves to the first one.
2. An empty city box is fine: the schema turns `""` into `undefined`, and `JSON.stringify` leaves it out of the body.
3. The form sends `POST /api/weddings` with `{ brideName, groomName, weddingDate, city? }`.
4. `handler()` checks `Origin` (403 `CSRF_ORIGIN_MISMATCH` if foreign), loads the session (401 `UNAUTHENTICATED` if missing) and validates the body (400 `VALIDATION_FAILED`).
5. `createWedding()` checks the user has no wedding yet (409 `WEDDING_EXISTS`), builds the slug and saves wedding + membership in one transaction.
6. If the slug is taken, it tries `-2`, `-3`, … up to 20 attempts.
7. The API answers `201 { data: { id, slug, status: "draft", role: "admin", isCreator: true } }` and the form goes to `/welcome`.

### …a user with a wedding opens `/welcome` or `/onboarding`

1. `/welcome` shows the wedding card: couple, date, city (only if given) and `host/slug`.
2. `/onboarding` sees the wedding and redirects to `/welcome` (one wedding per account).

## React

- **Client form (`"use client"`)** — `WeddingForm` validates in the browser with the shared Zod schema, so users get instant feedback and the rules can't drift from the server.
- **`useZodForm()`** — the shared hook in `components/forms/` (moved from auth) that validates on submit, then again as you type, and focuses the first error.
- **Props from the server** — the date range (`min`/`max`) is computed on the server and passed as props, so the browser doesn't guess "today".
- **Optional field** — the city `FormField` has no `required`; its label says "(optional)" so screen-reader users hear it too.
- **Conditional rendering** — `{city && (…)}` leaves the City row out of the card when there is no city.
- **`children`** — `WelcomeCard` shows the wedding card without knowing about weddings.

## Next.js

- **`redirect()`** in a server component sends the user elsewhere before anything renders.
- **`<Suspense>` + `await connection()`** — the part that reads the session runs per request; the page shell is still prerendered (◐ in the build). Needed because `cacheComponents` is on.
- **`getFormatter()`** from next-intl formats the date; `timeZone: "UTC"` keeps the stored calendar day.
- **Thin route** — `src/app/api/weddings/route.ts` only wires `handler()` to `createWedding()`; the rules live in `src/modules/weddings/`.

## Node.js

- **`Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" })`** gives today's date in India as `YYYY-MM-DD`, whatever time zone the server runs in.
- **String date compare** — `YYYY-MM-DD` strings compare correctly with `<` and `>`.
- **Zod `.transform()`** — tidies input once, on both sides: names and city get extra spaces collapsed (`"  Kozhikode,   Kerala "` → `"Kozhikode, Kerala"`), and an empty city becomes `undefined`.

## MongoDB

- **Transaction** — wedding and membership are written together; if one fails, neither is saved.
- **Unique index as the real guard** — `createdBy` unique means two clicks at once can't make two weddings. The early `exists()` check only gives a nicer error.
- **Duplicate-key error (code 11000)** — its `keyPattern` says which index failed: `slug` → try `-2`; `createdBy` → `WEDDING_EXISTS`.
- **`minimize: false`** keeps an empty `draft: {}` in the document instead of dropping it.
- **Optional field** — `city` is not `required`; when it is `undefined`, Mongoose doesn't store the field at all. No index, because nothing searches by city yet, so no new migration.

## What each file does

### Frontend pages

- `src/app/onboarding/page.tsx` — no session → `/login`; has wedding → `/welcome`; otherwise shows the form with today's date range
- `src/app/welcome/page.tsx` — no wedding → `/onboarding`; otherwise the welcome card with the wedding card inside

### Frontend components

- `src/components/onboarding/onboarding-card/` — heading, intro and frame around the form
- `src/components/onboarding/wedding-form/` — the form (names, date, optional city), calls `POST /api/weddings`
- `src/components/onboarding/wedding-card/` — couple, date, city (if given) and website address

### Shared

- `src/modules/weddings/weddings.schemas.ts` — `createWeddingSchema`, `weddingDateBounds()`, error keys; used by form and API
- `src/components/forms/form-field/` and `src/components/forms/use-zod-form/` — field with label/hint/error, and the validation hook
- `messages/en.json` → `Onboarding` — every label, hint, error and card string

### API route

- `src/app/api/weddings/route.ts` — `POST`: `handler({ auth: "user", body: createWeddingSchema })` → `createWedding()` → `201`

### Business logic (`src/modules/`)

- `src/modules/weddings/models/wedding.model.ts` — `Wedding` model (incl. optional `city`)
- `src/modules/weddings/models/membership.model.ts` — `Membership` model
- `src/modules/weddings/slug.ts` — `buildSlug(bride, groom, date, attempt)`
- `src/modules/weddings/create-wedding.ts` — `createWedding()`: one-per-account check, transaction, slug retry
- `src/modules/weddings/get-my-wedding.ts` — `getMyWedding()` for server pages

### Server infrastructure (`src/server/`)

- `src/server/http.ts` — `handler()` gained the `auth: "user"` option and `ctx.user`
- `src/server/db.ts` — `withTransaction()`
- `src/server/errors.ts` — `UNAUTHENTICATED`, `WEDDING_EXISTS`

### Database (migrations)

- `migrations/20261121000000-wedding-indexes.js` — `weddings.slug` unique, `weddings.createdBy` unique, `memberships {weddingId, userId}` unique, `memberships.userId`

### How they connect

```text
WeddingForm                     src/components/onboarding/wedding-form/wedding-form.tsx
  │  createWeddingSchema         src/modules/weddings/weddings.schemas.ts
  ▼  fetch POST /api/weddings
route.ts                        src/app/api/weddings/route.ts
  ▼
handler({ auth: "user" })       src/server/http.ts   (Origin, session, Zod)
  ▼
createWedding()                 src/modules/weddings/create-wedding.ts
  │  buildSlug()                 src/modules/weddings/slug.ts
  │  withTransaction()           src/server/db.ts
  ▼
WeddingModel + MembershipModel  src/modules/weddings/models/*.model.ts
  ▼
MongoDB: weddings, memberships

/welcome → getMyWedding()       src/modules/weddings/get-my-wedding.ts → WeddingCard
```

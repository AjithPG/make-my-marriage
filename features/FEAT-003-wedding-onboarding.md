# FEAT-003 — Wedding onboarding (create your wedding)

| Field    | Value                                      |
| -------- | ------------------------------------------ |
| Status   | In progress                                |
| Priority | Must                                       |
| Effort   | M                                          |
| PRD      | §5.2 FR-2.1, flow A steps 2–3, §5.6 FR-6.1 |
| Depends  | FEAT-002 Authentication (login + sessions) |
| Created  | 2026-11-21                                 |

## 1. Problem

After logging in, a new user lands on `/welcome` and can do nothing else. The whole product
(site, guests, to-dos) hangs off a wedding, so the first thing a couple needs is to create one:
names and wedding date. Without it, the PRD metric "sign-up → published site in one sitting"
can't start.

## 2. Scope

**In scope**

- `/onboarding` page with a form: bride's name, groom's name, wedding date, and an optional
  city or town (free text; change added 2026-11-22).
- `POST /api/weddings`: creates the wedding and the creator's Admin membership in one transaction.
- Slug generated on the server: `bride-groom-yyyy-mm-dd` (lowercase English letters, numbers, `-`).
- `/welcome` decides: no wedding → `/onboarding`; has wedding → shows a wedding card with names,
  date, city (when given) and the saved website address (read-only).
- **One wedding per account** (enforced by a unique index).
- `handler()` gets an `auth` option (first logged-in write).

**Out of scope** (and where it goes instead)

- Live URL preview while typing — dropped.
- Full venue (venue name, address, Google Maps link) — Events feature (venues live on each event).
- City in the slug — the slug stays `bride-groom-yyyy-mm-dd`.
- Editing the slug and `GET /api/slugs/availability` — Settings feature.
- Preloaded Kerala to-do checklist — To-do feature.
- `invitations` document (message template, design) — Invitation feature.
- Team invites / collaborators joining a wedding — **V2**.
- More than one wedding per account, wedding switcher — V2.
- Signup auto-login — signup keeps going to `/login`.
- Dashboard `/w/[weddingId]` and `proxy.ts` — Dashboard feature.

## 3. User stories

- As a bride or groom who just logged in, I want to enter our names and wedding date so that our
  wedding workspace exists.
- As a returning user who already created a wedding, I want to skip the form and see my wedding.

## 4. Acceptance criteria

- [ ] **AC-1** Given a logged-in user with no wedding, when they open `/welcome`, then they are
      redirected to `/onboarding`.
- [ ] **AC-2** Given valid input (`Anu`, `Ajith`, a date within range), when the form is
      submitted, then `POST /api/weddings` returns `201` with
      `{ data: { id, slug: "anu-ajith-2027-02-14", status: "draft", role: "admin", isCreator: true } }`
      and the browser goes to `/welcome`, which shows the names, date and
      `makemymarriage.in/anu-ajith-2027-02-14`.
- [ ] **AC-3** Atlas has one `weddings` document (`status: draft`, `timeZone: Asia/Kolkata`,
      `createdBy` = user) and one `memberships` document (`role: admin`, `isCreator: true`).
      If either insert fails, neither is saved.
- [ ] **AC-4** Given a user who already created a wedding, when they call `POST /api/weddings`
      again, then `409 WEDDING_EXISTS` and nothing is written; opening `/onboarding` redirects to
      `/welcome`.
- [ ] **AC-5** Given another wedding already uses `anu-ajith-2027-02-14`, when a second couple
      with the same names and date is created, then their slug is `anu-ajith-2027-02-14-2`
      (then `-3`, …).
- [ ] **AC-6** Names: required, trimmed, 1–60 chars, English letters, spaces, `.` `'` `-` only.
      Anything else → `400 VALIDATION_FAILED` with details per field; the form shows the error
      under the field.
- [ ] **AC-7** Wedding date: `YYYY-MM-DD`, from today to today + 3 years (today in
      `Asia/Kolkata`). Past or too-far dates → `400 VALIDATION_FAILED`.
- [ ] **AC-8** No session → `POST /api/weddings` returns `401 UNAUTHENTICATED`; `/onboarding`
      and `/welcome` redirect to `/login`. Foreign `Origin` → `403 CSRF_ORIGIN_MISMATCH`.
      Unknown body fields → `400`.
- [ ] **AC-9** City is optional. Given an empty or blank city, the wedding is created with no
      `city` field and the `/welcome` card has no City row. Given ` Kozhikode,   Kerala`,
      `weddings.city` is `Kozhikode, Kerala` and the card shows it under "City". Allowed: 1–60
      chars after trimming, an English letter first, then English letters, spaces and `.` `,`
      `'` `-`. Anything else (for example Malayalam script, or `1Kochi`) → `400 VALIDATION_FAILED`
      with `details[].path = "city"`, shown under the field. The slug doesn't change.

## 5. Technical design

- **API:** `POST /api/weddings` (User).
  - Body: `{ brideName: string, groomName: string, weddingDate: "YYYY-MM-DD", city?: string }`
    (strict; `""` or blank `city` = not given).
  - `201` → `{ data: { id, slug, status, role, isCreator } }`.
  - Errors: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `CSRF_ORIGIN_MISMATCH`, `WEDDING_EXISTS` (new, 409).
- **Data:**
  - `weddings` (Database Design §3.5): `slug`, `previousSlugs: []`, `brideName`, `groomName`,
    `weddingDate` (stored as UTC midnight of the chosen date), `city` (optional, omitted when not
    given), `timeZone: "Asia/Kolkata"`,
    `draft: {}`, `status: "draft"`, `galleryVisible: false`, `searchIndexable: false`,
    `photoCount: 0`, `createdBy`. Later-feature fields (`published`, `publishedAt`,
    `deletingAt`) are not added yet. `city` is an addition to Database Design §3.5 (no index).
  - `memberships` (§3.6): `weddingId`, `userId`, `role`, `isCreator`.
  - Migration `wedding-indexes` (with `down`):
    - `weddings { slug: 1 }` unique
    - `weddings { createdBy: 1 }` unique — enforces one wedding per account
    - `memberships { weddingId: 1, userId: 1 }` unique
    - `memberships { userId: 1 }` — "my wedding" lookup
- **Modules / server code:**
  - `src/modules/weddings/weddings.schemas.ts` — shared Zod `createWeddingSchema` (zod only, no `server-only`).
  - `src/modules/weddings/models/wedding.model.ts`, `models/membership.model.ts`.
  - `src/modules/weddings/slug.ts` — `buildSlug(bride, groom, date)`.
  - `src/modules/weddings/create-wedding.ts` — `createWedding(userId, input)`: transaction,
    slug retry on duplicate `slug`, `WEDDING_EXISTS` on duplicate `createdBy`.
  - `src/modules/weddings/get-my-wedding.ts` — `getMyWedding(userId)` for server pages.
  - `src/server/db.ts` — add `withTransaction()`.
  - `src/server/errors.ts` — add `UNAUTHENTICATED` (401), `WEDDING_EXISTS` (409).
  - `src/server/http.ts` — `handler({ auth: "user", ... })` loads the session from the cookie and
    passes `ctx.user`; missing/expired → `UNAUTHENTICATED`.
  - `src/app/api/weddings/route.ts` — thin `POST`.
- **UI:**
  - `src/app/onboarding/page.tsx` — server page: no session → `/login`; has wedding → `/welcome`.
  - `src/components/onboarding/wedding-form/` — client form, same pattern as the signup form
    (labels, linked errors, focus first error, pending state). Date input `type="date"` with
    `min`/`max`.
  - `src/components/onboarding/wedding-card/` — names, formatted date, website address.
  - `src/app/welcome/page.tsx` — redirect to `/onboarding` when no wedding; show wedding card.
  - `messages/en.json` → new `Onboarding` namespace (title, labels, errors, button, card).
- **Security / limits:** logged-in only; one wedding per account (unique index, so two
  parallel requests can't both succeed); no role check needed (no wedding exists yet).
- **Env / setup (you):** none. Run `npm run migrate` after D3.

### Decisions

| Decision                | Choice                                                                                                              | Why                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Slug format             | `[a-z0-9-]`, `bride-groom-yyyy-mm-dd`, suffix `-2`, `-3` on clash; any run of non-letters in a name becomes one `-` | Matches docs (Database Design §3.5, PRD FR-6.1)                         |
| Name order in slug      | Bride first                                                                                                         | PRD FR-6.1 (docs' examples are groom first)                             |
| Name characters         | English letters, spaces, `.` `'` `-`, 1–60 chars                                                                    | English only; allows "D'Souza", "Mary-Ann"                              |
| Weddings per account    | Exactly one, unique index on `weddings.createdBy`                                                                   | Keep V1 simple; no switcher                                             |
| Collaborators / invites | V2                                                                                                                  | Avoid complexity now                                                    |
| Date range              | Today … today + 3 years, `Asia/Kolkata`                                                                             | No past dates                                                           |
| To-dos, invitation doc  | Not created now                                                                                                     | Built with their own features                                           |
| Slug preview / edit     | No live preview; read-only on `/welcome`; edit in Settings later                                                    | Simpler form                                                            |
| Wedding city            | Optional free text, 1–60 chars, English letters + spaces `.` `,` `'` `-`; on the `/welcome` card; not in the slug   | Added 2026-11-22 at the human's request; full venues come with Events   |
| Memberships now         | Yes, creator Admin row                                                                                              | Roles live in memberships (CLAUDE.md); future permission checks need it |

## 6. Develop

- [x] D1 `errors.ts`: `UNAUTHENTICATED`, `WEDDING_EXISTS`; `db.ts`: `withTransaction()`
- [x] D2 `handler({ auth: "user" })` + `ctx.user`
- [x] D3 Wedding + membership models; migration `wedding-indexes` (up + down); `npm run migrate`
- [x] D4 `weddings.schemas.ts` (names, date range) + `slug.ts`
- [x] D5 `createWedding()` and `getMyWedding()`
- [x] D6 `POST /api/weddings` route
- [x] D7 `/onboarding` page + `wedding-form` component + `Onboarding` strings
- [x] D8 `/welcome` redirect + `wedding-card` component
- [x] D9 `npm run typecheck` and `npm run build` pass
- [x] D10 Optional `city`: schema, model, `createWedding()`, `getMyWedding()`, form field, card row, strings; typecheck + build (AC-9)

## 7. QA

- [ ] Q1 Happy path in the browser: login → `/onboarding` → create → `/welcome` shows card (AC-1, AC-2)
- [ ] Q2 Atlas: wedding + membership documents look right (AC-3)
- [ ] Q3 `curl`: second create → 409; same names/date from another account → `-2` slug (AC-4, AC-5)
- [ ] Q4 `curl`: bad names, Malayalam name, past date, date > 3 years, extra field → 400 (AC-6, AC-7)
- [ ] Q7 City: empty → no field + no card row; messy spacing tidied; Malayalam / `1Kochi` / 61 chars → 400 (AC-9)
- [ ] Q5 `curl`: no cookie → 401; wrong Origin → 403 (AC-8)
- [ ] Q6 Accessibility: keyboard only, visible focus, labels/errors linked, mobile width, 200% zoom

## 8. Review

- [ ] R1 Folder rules and dependency direction respected (`CLAUDE.md`)
- [ ] R2 Security: input validated with Zod, errors use codes, session checked on the server
- [ ] R3 No Tailwind utilities in JSX; strings in `messages/en.json`

## 9. Learning notes

See [plan/wedding-onboarding/learning.md](../plan/wedding-onboarding/learning.md).

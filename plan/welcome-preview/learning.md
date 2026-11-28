# Welcome Preview — What Was Built

Status: built and tested 2026-11-29 (D1–D9, QA Q1–Q9, review R1–R3). Known and accepted: the 29 February upper date limit, `deleting` weddings vs the one-per-account check, closing the dialog while a save runs, and the "saved" announcement timing.
Spec: [features/FEAT-004-welcome-preview.md](../../features/FEAT-004-welcome-preview.md) · Onboarding notes: [../wedding-onboarding/learning.md](../wedding-onboarding/learning.md)

## Key ideas (in brief)

- **Partial update (`PATCH`)** — the client sends only the fields that changed, e.g. `{ "city": "Thrissur" }`. Fields that aren't sent are left alone and aren't checked, so a wedding whose date has passed can still change its city.
- **Membership check** — before changing a wedding, the server looks up a `memberships` row for this user and this `weddingId`. Roles live there, never in the session, so the check is fresh on every request.
- **Same answer for "not yours" and "doesn't exist"** — both return `403 FORBIDDEN`, so nobody can probe which wedding ids exist.
- **Server-side countdown** — "days to go" is worked out on the server for each request using today's date in `Asia/Kolkata`. No client clock, no timers.

## Steps (in order)

1. ✅ `FORBIDDEN` (403) in `src/server/errors.ts`
2. ✅ `updateWeddingFieldsSchema`, `updateWeddingSchema` (adds "at least one field") and `weddingIdParamsSchema`; field rules shared with `createWeddingSchema`
3. ✅ `updateWedding(userId, weddingId, input)`: membership check, `$set` / `$unset`, slug untouched
4. ✅ `PATCH /api/weddings/[weddingId]`
5. ✅ `daysUntilWedding(weddingDate, now)` in `src/modules/weddings/countdown.ts`
6. ✅ shadcn `dialog`; `WeddingForm` gets `mode="edit"` (only changed fields, `onSaved`, `onCancel`); `useZodForm` gets a `pick` option
7. ✅ `EditWeddingDialog` + `EditWeddingTrigger`; `WeddingCard` redesigned as the preview; strings
8. ✅ Header: `WelcomeShell` redesign, `AccountMenu`, filled Log out pill; `welcome-card` deleted
9. ✅ `/welcome` wiring (countdown, dialog, Add wedding location)
10. ✅ `npm run typecheck` and `npm run build` pass

## What happens when…

### …the couple opens `/welcome`

1. The static shell (header bar with the logo) is sent straight away.
2. Two `<Suspense>` parts then run per request: `HeaderAccount` (avatar, Log out, mobile menu) and `WeddingPreview` (the card).
3. Both call `getSession()`. It is wrapped in React `cache()`, so it is one database lookup per request.
4. `WeddingPreview` loads `getMyWedding()`, works out `daysUntilWedding()` and today's date bounds, and renders `WeddingCard` inside `EditWeddingDialog`.
5. The card shows the title `Anu & Ajith's Wedding` (the page's `h1`), the date, the city or an **Add wedding location** button, the countdown and the website address.

### …they edit the wedding

1. **Edit wedding details** opens the dialog; focus goes to the first field. **Add wedding location** opens it with focus in the city field.
2. On Save, the form compares each value (trimmed) with the starting value. Nothing changed → the dialog closes and no request is sent.
3. Only the changed fields are checked with `updateWeddingFieldsSchema` in the browser. Errors show under the fields, as on onboarding.
4. The form sends `PATCH /api/weddings/:weddingId` with only those fields. An empty city is sent as `{ "city": "" }`.
5. `handler()` checks `Origin` (403 `CSRF_ORIGIN_MISMATCH`), the session (401 `UNAUTHENTICATED`), the body (`updateWeddingSchema`) and the path (`weddingIdParamsSchema`, 24 hex characters). Any of those fails → 400 `VALIDATION_FAILED`.
6. `updateWedding()` checks the membership (403 `FORBIDDEN`), then runs one `findOneAndUpdate`: `$set` for the sent fields, `$unset: { city: "" }` when the city was cleared. `slug` is never in the update.
7. `200 { data: { id, slug, brideName, groomName, weddingDate: "YYYY-MM-DD", city? } }`.
8. The dialog closes, `router.refresh()` re-renders the server card with the new details, "Wedding details saved" is announced and focus goes back to the Edit button.

### …someone on a phone opens the account menu

1. The menu button (`Open account menu`, `aria-expanded`) shows a panel with the name, email and **Log out**.
2. `Esc` or the button closes it, and focus goes back to the button.

## React

- **Context (`createContext` / `useContext`)** — `EditWeddingDialog` holds the dialog state; the two `EditWeddingTrigger` buttons inside the server-rendered card reach it through context. One dialog, two ways to open it.
- **Server component with client children** — `WeddingCard` is a server component, yet it renders the client `EditWeddingTrigger`. The server sends the HTML, and only the buttons run in the browser.
- **`useRef` for focus** — the dialog remembers which button opened it and puts focus back there on close. After a save focus goes to the Edit button, because the "Add wedding location" button may be gone by then.
- **Uncontrolled inputs with `defaultValue`** — the edit form starts pre-filled. Values are read with `FormData` on submit, just like onboarding.
- **Live region (`role="status"`)** — a hidden paragraph whose text changes to "Wedding details saved", so screen readers announce it politely.
- **`useTransition`** — `startRefresh(() => router.refresh())` gives a `refreshing` flag that stays true until the refreshed card has arrived. The dialog waits for it before reopening.
- **`cache()` from React** — `getSession()` runs once per request even though the header and the page both ask for it.

## Next.js

- **Dynamic route segment `[weddingId]`** — `src/app/api/weddings/[weddingId]/route.ts` receives `params.weddingId`; `handler()` checks it with Zod.
- **`router.refresh()`** — re-runs the server components for the current page without a full reload, so the card shows the saved details.
- **Two `<Suspense>` parts** — with `cacheComponents`, anything that reads cookies or the clock must sit inside `<Suspense>` after `connection()`. The header's account part and the card each have their own, and the logo stays static.
- **shadcn `Dialog` (Radix)** — gives focus trapping, `Esc` to close, `aria-labelledby` from `DialogTitle` and focus return out of the box.

## Node.js

- **`Intl.DateTimeFormat("en-IN")`** — formats the card's date day-first ("Sunday, 14 February 2027"). Plain `"en"` means US English, which puts the month first.
- **Whole days in a time zone** — `daysUntilWedding()` turns "today in Asia/Kolkata" into a UTC-midnight date and compares it with the stored UTC-midnight wedding date. The server's own time zone never matters.

## MongoDB

- **`findOneAndUpdate` with `$set` and `$unset`** — one atomic write. `$unset` removes the `city` field completely, so there is no `city: null` or `""` left in the document.
- **`$in` over all memberships** — `getMyWedding()` asks for any of the user's weddings in one query, so a leftover membership can't hide the real wedding.
- **`runValidators: true`** — the model's rules (max length, trim) also run on updates. Mongoose skips them on updates by default.
- **Filter `{ _id, status: { $ne: "deleting" } }`** — a wedding being deleted can't be edited.
- No new fields, indexes or migration: `memberships` already has the unique `{ weddingId, userId }` index the check uses.

## Bugs fixed

- **2026-11-29 — date shown month-first (QA F1, AC-1).** Cause: the app's next-intl locale is `"en"`, which `Intl` treats as US English ("Sunday, February 14, 2027"). `getFormatter({ locale })` didn't help, because `src/i18n/request.ts` always returns `"en"`. Fix: `WeddingCard` formats the date with `Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" })`.
- **2026-11-29 — stuck on `/onboarding` after creating a wedding (QA F2).** Cause: a wedding had been deleted by hand but its membership stayed. `getMyWedding()` only looked at the user's first membership, found no wedding for it and returned `null`, so `/welcome` kept redirecting to `/onboarding`. Fix: `getMyWedding()` reads all the user's memberships and picks the oldest wedding among them that exists and isn't `deleting` (`{ _id: { $in: ids } }`, sorted by `_id`).
- **2026-11-29 — a quick second edit could undo the first (review issue 1).** Cause: after a save, `router.refresh()` brings the new `initialValues` a moment later. Reopening the dialog before that started the form with the old values, while "what changed" was compared with the new ones. So an untouched field could be sent back with its old value (e.g. `{ city: "" }`, which removes the city). Fix: the refresh runs in `startTransition`, and a click on Edit or Add location during it waits and opens the dialog once the refresh is done.
- **2026-11-29 — dialog animated with reduced motion on (review issue 4).** Cause: the shadcn dialog's fade and zoom classes had no `motion-safe:`. Fix: the overlay and content animations in `src/components/ui/dialog.tsx` are now `motion-safe:` only.

## What each file does

### Frontend pages

- `src/app/welcome/page.tsx` — loads the wedding, works out the countdown and date bounds per request, renders the card inside the edit dialog.

### Frontend components

- `src/components/auth/welcome-shell/welcome-shell.tsx` — header bar (logo, avatar, Log out / account menu) and the page area; also used by `/onboarding`.
- `src/components/auth/account-menu/account-menu.tsx` — phone-only menu button and panel (name, email, Log out).
- `src/components/auth/logout-button/logout-button.tsx` — now a filled wine pill; takes a `className` for the compact header size.
- `src/components/onboarding/wedding-card/wedding-card.tsx` — the preview card (pill, monogram, title, details, countdown, Edit button, website address) and its skeleton.
- `src/components/onboarding/edit-wedding-dialog/edit-wedding-dialog.tsx` — `EditWeddingDialog` (dialog, live message, focus return) and `EditWeddingTrigger` (Edit / Add location buttons).
- `src/components/onboarding/wedding-form/wedding-form.tsx` — one form, two modes: create (POST, go to `/welcome`) and edit (PATCH changed fields, `onSaved`).
- `src/components/onboarding/onboarding-card/onboarding-card.module.css` — keeps the onboarding card narrow now that the page area is wider.
- `src/components/ui/dialog.tsx` — shadcn dialog; its close button takes a translated `closeLabel`; animations only with `motion-safe:`.
- Deleted: `src/components/auth/welcome-card/` (its name / email list moved into the header).

### Shared

- `src/modules/weddings/weddings.schemas.ts` — create and update schemas share the same name, date and city rules; plus the `weddingId` path schema.
- `src/components/forms/use-zod-form/use-zod-form.ts` — new `pick` option, so only chosen fields are validated.
- `messages/en.json` — `Onboarding.card` (preview texts, countdown plurals), `Onboarding.edit` (dialog texts), `Auth.welcome` (header texts).

### API route

- `src/app/api/weddings/[weddingId]/route.ts` — thin `PATCH`: `handler({ auth: "user", params, body })` → `updateWedding()`.

### Business logic (`src/modules/`)

- `src/modules/weddings/update-wedding.ts` — membership check, `$set` / `$unset`, returns the updated wedding.
- `src/modules/weddings/countdown.ts` — `daysUntilWedding()`.
- `src/modules/auth/session.ts` — `getSession()` wrapped in React `cache()`.
- `src/modules/weddings/get-my-wedding.ts` — (QA F2) skips memberships whose wedding is gone or `deleting`.

### Server infrastructure (`src/server/`)

- `src/server/errors.ts` — new `FORBIDDEN` (403).

### Database (migrations)

- None. The membership check uses the existing `{ weddingId, userId }` index from `wedding-indexes`.

## How they connect

```
EditWeddingTrigger → EditWeddingDialog → WeddingForm (mode="edit")
  src/components/onboarding/edit-wedding-dialog/edit-wedding-dialog.tsx
  src/components/onboarding/wedding-form/wedding-form.tsx
        │  PATCH /api/weddings/:weddingId  { only changed fields }
        ▼
src/app/api/weddings/[weddingId]/route.ts
        ▼
handler()  — Origin, session, Zod body + params        src/server/http.ts
        ▼
updateWedding()                                        src/modules/weddings/update-wedding.ts
  ├─ MembershipModel.exists({ weddingId, userId })     src/modules/weddings/models/membership.model.ts
  └─ WeddingModel.findOneAndUpdate($set / $unset)      src/modules/weddings/models/wedding.model.ts
        ▼
MongoDB Atlas: memberships, weddings
        ▲
/welcome page → getMyWedding() + daysUntilWedding()    src/app/welcome/page.tsx
  → WeddingCard (re-rendered by router.refresh())      src/components/onboarding/wedding-card/wedding-card.tsx
```

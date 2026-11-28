# FEAT-004 — Welcome preview with edit dialog

| Field    | Value                                                   |
| -------- | ------------------------------------------------------- |
| Status   | Approved                                                |
| Priority | Must                                                    |
| Effort   | M                                                       |
| PRD      | §5.2 FR-2.1, flow A step 2; API Design §3.2 `PATCH {w}` |
| Depends  | FEAT-003 Wedding onboarding (wedding + optional city)   |
| Created  | 2026-11-22                                              |

## 1. Problem

After onboarding, `/welcome` shows a plain list of the wedding details, and nothing can be
changed. A typo in a name, a date that moves or a city added later means the couple is stuck.
The page should feel like a small preview of their wedding (title, names, date, days to go,
city) and let them fix the details in place.

## 2. Scope

**In scope**

- `/welcome` wedding card redesigned as a preview: title `Anu & Ajith's Wedding`, names, full
  date, city (or an "Add wedding location" button), days countdown, website address.
- `/welcome` header from the updated Stitch design, keeping the current `BrandLogo` unchanged:
  desktop = logo, avatar with the user's initial, filled **Log out** button; mobile = logo,
  avatar, menu button that opens a small account panel (name, email, Log out). This replaces
  the old welcome card (name / email list and "coming soon" note).
- **Edit wedding details** button that opens a dialog with the wedding form, pre-filled.
- `PATCH /api/weddings/:weddingId`: partial update of `brideName`, `groomName`, `weddingDate`,
  `city` (including clearing the city). Member role (Admin or Manager).
- Countdown computed on the server per request, in `Asia/Kolkata`.
- shadcn `dialog` component.
- New error code `FORBIDDEN` (403).

**Out of scope** (and where it goes instead)

- **Go to dashboard** button, and later logins going straight to the dashboard — FEAT-005
  Dashboard shell (`/w/[weddingId]`, `proxy.ts`). Until then, every login still lands on `/welcome`.
- Changing the web address (slug) — Settings feature (`PATCH {w}/settings`). Editing names or
  the date never changes the slug.
- A stored, custom wedding title — the title is built from the names.
- Muhurtham time, auditorium / venue — Events feature.
- Live-ticking countdown (hours, minutes) — days only, computed on page load.
- Couple photo, story, family names (`draft` content) — couple-details feature.
- Membership check inside `handler()` (`auth: "member"`) — added when the second wedding-scoped
  route arrives (Events); see Decisions.

## 3. User stories

- As a couple who just created our wedding, I want to see it shown nicely with the days left so
  that it feels real and I can check the details.
- As a couple who made a typo or changed plans, I want to edit the names, date or city without
  starting over.
- As a couple who skipped the city, I want an obvious way to add it later.

## 4. Acceptance criteria

- [ ] **AC-1** Given a logged-in user whose wedding is Anu / Ajith / 2027-02-14 / Kochi, when they
      open `/welcome`, then the card shows the label "Your wedding", the title
      "Anu & Ajith's Wedding", "Anu & Ajith", "Sunday, 14 February 2027", "Kochi" under the label "Venue & location" (the
      `city` value entered in the onboarding form), the days
      countdown, the website address `<host>/anu-ajith-2027-02-14` and an
      **Edit wedding details** button. The wedding title is the page's `h1`.
- [ ] **AC-11** Header (desktop, ≥ 768px): the current `BrandLogo` (unchanged, links to `/`) on
      the left; on the right a round avatar with the user's first initial and a filled wine
      **Log out** button. The avatar is decorative; screen readers hear "Signed in as Radha"
      (visually hidden text). Log out works as before (`204`, cookie cleared, → `/login`).
- [ ] **AC-12** Header (mobile, < 768px): logo, avatar and a menu button (accessible name
      "Open account menu", `aria-expanded`). Pressing it opens a panel with the user's name,
      email and **Log out**; `Esc` or the button closes it and focus returns to the button.
      Nothing else is in the menu.
- [ ] **AC-2** Countdown uses today's date in `Asia/Kolkata`: wedding 84 days ahead →
      "84 days to go"; tomorrow → "1 day to go"; today → "Today is the day!"; date already
      passed → no countdown shown.
- [ ] **AC-3** Given a wedding with no city, the card shows an **Add wedding location** button
      instead of the city line; it opens the edit dialog with focus in the city field.
- [ ] **AC-4** When **Edit wedding details** is pressed, a dialog titled "Edit wedding details"
      opens with all four fields pre-filled and focus in the first field. Cancel, the close
      button and `Esc` close it without any request, and focus returns to the button that
      opened it.
- [ ] **AC-5** Given the dialog, when the user changes the city to `Thrissur` and saves, then
      `PATCH /api/weddings/:weddingId` is sent with **only the changed fields**
      (`{ "city": "Thrissur" }`) and returns `200` with
      `{ data: { id, slug, brideName, groomName, weddingDate: "YYYY-MM-DD", city } }`. The dialog
      closes, the card shows "Thrissur", and "Wedding details saved" is announced (polite live
      region). The `slug` in Atlas is unchanged, even when names or the date are edited.
- [ ] **AC-6** Given the dialog, when the user empties the city and saves, then the request
      sends `{ "city": "" }`, the `city` field is removed from the `weddings` document in Atlas,
      and the card shows **Add wedding location**.
- [ ] **AC-7** Given the dialog, when nothing was changed and the user saves, then the dialog
      closes and no request is sent.
- [ ] **AC-8** Validation is the same as FEAT-003 (names AC-6, date AC-7, city AC-9) for each
      field that is sent. Invalid values → `400 VALIDATION_FAILED` with `details[].path`, shown
      under the field in the dialog, focus on the first error, the dialog stays open. An empty
      body `{}` or an unknown field → `400`. A field that isn't sent isn't checked (a wedding
      whose date has passed can still change its city).
- [ ] **AC-9** No session → `401 UNAUTHENTICATED` (the dialog sends the user to `/login`).
      Foreign `Origin` → `403 CSRF_ORIGIN_MISMATCH`. A `weddingId` the user isn't a member of
      (another couple's, or one that doesn't exist) → `403 FORBIDDEN` and nothing changes.
      A malformed `weddingId` (not 24 hex characters) → `400 VALIDATION_FAILED`.
- [ ] **AC-10** Accessibility: the dialog has an accessible name, traps focus, works with keyboard
      only and has visible focus; on a 390px-wide screen and at 200% zoom it fits and scrolls
      without content being cut off; the countdown is read as one phrase ("84 days to go").

## 5. Technical design

- **API:** `PATCH /api/weddings/:weddingId` (Member).
  - Params: `{ weddingId }` — 24 hex characters.
  - Body (strict, at least one field): `{ brideName?, groomName?, weddingDate?, city? }`, same
    rules as `createWeddingSchema`; `city: ""` (or blank) means "remove the city".
  - `200` → `{ data: { id, slug, brideName, groomName, weddingDate: "YYYY-MM-DD", city? } }`.
  - Errors: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `CSRF_ORIGIN_MISMATCH`, `FORBIDDEN` (new, 403).
- **Data:** no new fields, no new indexes, no migration. Update with `$set` for sent fields and
  `$unset: { city: "" }` when the city is cleared. Filter: `{ _id: weddingId, status: { $ne: "deleting" } }`.
- **Modules / server code:**
  - `src/server/errors.ts` — add `FORBIDDEN` (403).
  - `src/modules/weddings/weddings.schemas.ts` — `updateWeddingSchema` (the create fields made
    optional; `city` "" → `null` = remove; refine "at least one field") and
    `weddingIdParamsSchema`. Field rules are shared with `createWeddingSchema`, not copied.
  - `src/modules/weddings/update-wedding.ts` — `updateWedding(userId, weddingId, input)`: loads
    the caller's membership for that wedding (`admin` or `manager`, else `FORBIDDEN`), applies
    the update, returns the updated wedding. Never touches `slug`.
  - `src/modules/weddings/countdown.ts` — `daysUntilWedding(weddingDate, now)`: whole days from
    today in `Asia/Kolkata` to the stored calendar day; negative when passed.
  - `src/app/api/weddings/[weddingId]/route.ts` — thin `PATCH`:
    `handler({ auth: "user", params: weddingIdParamsSchema, body: updateWeddingSchema })`.
- **UI:**
  - `src/components/ui/dialog.tsx` — added with the shadcn CLI.
  - `src/components/auth/welcome-shell/` — header redesigned (AC-11, AC-12); receives the
    user's name and email. `BrandLogo` is used as is — no change to the logo component.
    `/onboarding` uses the same shell, so it gets the same header. The header now needs the
    session, so the user part (avatar, Log out, menu) renders inside the per-request
    `<Suspense>` part; the logo stays in the static shell.
  - `src/components/auth/account-menu/` — client component for the mobile menu button + panel
    (same keyboard pattern as `home/mobile-nav`: `Esc` closes, focus returns to the toggle).
  - `src/components/auth/logout-button/` — restyled as the filled wine pill via `className`.
  - `src/components/auth/welcome-card/` — no longer used on `/welcome`; delete it if nothing
    else imports it. The page skeleton moves to the preview card.
  - `src/components/onboarding/wedding-form/` — gains an edit mode: `initialValues`, submit label,
    sends `PATCH` with only the changed fields, calls `onSaved` instead of navigating. Same
    labels, hints, errors and focus behaviour as onboarding.
  - `src/components/onboarding/edit-wedding-dialog/` — client component: trigger button(s),
    shadcn `Dialog` with the form, `router.refresh()` after save, "Wedding details saved" live
    message, focus back to the trigger. Supports opening with focus in the city field (AC-3).
  - `src/components/onboarding/wedding-card/` — redesigned as the preview (AC-1, AC-2, AC-3);
    receives `daysToGo` from the page.
  - `src/app/welcome/page.tsx` — computes `daysUntilWedding()` per request (already inside
    `<Suspense>` after `connection()`), passes the wedding and date bounds to the card and dialog.
  - `messages/en.json` → `Onboarding.card` (title, countdown with ICU plural, add location,
    edit button) and `Onboarding.edit` (dialog title, description, save, saving, cancel, saved).
  - **Visual design:** Stitch project "Make My Marriage Project", screens
    "My Wedding Dashboard" (desktop, `34b3451e8e674b18894f03d74df5eef5`) and "My Wedding Dashboard
    Mobile" (`a45fd75036d3453a843fd6019848d0ef`, updated 2026-11-22). Snapshots:
    [desktop](assets/FEAT-004/stitch-desktop.jpg), [mobile](assets/FEAT-004/stitch-mobile.jpg).
    - **Take from the design:** white rounded card on the mist background; "Your wedding" pill
      label; Fraunces title; couple names in italic wine below it; thin divider with a dot;
      details panel (calendar + map-pin icons in round badges, small uppercase wine labels,
      values in the heading font); countdown panel on the wine tint with a big wine number and
      "days to go". Desktop: details and countdown side by side, buttons centred below. Mobile:
      everything stacked, full-width button. Mobile: decorative monogram circle with the
      couple's initials (`A & A`, `aria-hidden`) above the title, and a dot–diamond–dot divider.
      Header as in AC-11 / AC-12.
    - **Change from the design:**
      - Label "Wedding date & time" → "Wedding date" (time comes with Events). The
        "Venue & location" label stays as designed; its value is the location entered in the
        onboarding form (`weddings.city`), e.g. "Kochi, Kerala".
      - Drop **Go to Dashboard** (FEAT-005).
      - Put the website address line below the Edit button.
      - Pill label text "Your wedding celebration" → "Your wedding".
      - **Logo:** keep the project's current `BrandLogo` (mark + "Make My Marriage" wordmark)
        exactly as it is; ignore Stitch's logo styling.
      - Drop the "Counting down together" pill (decorative text, no meaning).
      - Fonts and colours from `globals.css` (Fraunces / Inter, wine `#7A1F33`), not Stitch's
        Noto Serif. Text sizes follow CLAUDE.md (no 11–13px labels; smallest 14px).
      - The mobile sample shows "Grand Hyatt Bolgatty"; ours shows whatever the couple typed in
        the onboarding location field. Separate auditorium details per event come with Events.
- **Security / limits:** logged-in only; membership for **that** `weddingId` checked on every
  request (roles live in `memberships`, never in the session); the query always filters on the
  wedding id from the path after the membership check; strict body; no rate limit (logged-in,
  low-value writes).
- **Env / setup (you):** none.

### Decisions

| Decision                  | Choice                                                                                 | Why                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Where to edit             | Dialog on `/welcome`                                                                   | Simpler than an edit mode on `/onboarding`; user stays on the page (decided 2026-11-22) |
| Slug on edit              | Never changes; slug editing is in Settings                                             | Decided 2026-11-22; shared links keep working                                           |
| Title                     | Built from names: `{bride} & {groom}'s Wedding`                                        | No title field needed yet                                                               |
| What the form sends       | Only changed fields; nothing changed → no request                                      | Matches `PATCH` partial updates; a past date isn't re-validated when only city changes  |
| Clearing the city         | `city: ""` → `$unset`                                                                  | One form value for "remove"; no `null` in the API                                       |
| Who can edit              | Member (Admin or Manager)                                                              | API Design §3.2                                                                         |
| Not a member / no wedding | `403 FORBIDDEN` for both                                                               | API Design §2; never reveal whether another wedding exists                              |
| Membership check location | Inside `updateWedding()` for now; moves into `handler()` with the second wedding route | Add a layer only when a second feature needs it (CLAUDE.md)                             |
| Countdown                 | Whole days, server-computed, `Asia/Kolkata`; hidden once the date has passed           | No client clock or timers; matches the date rules of FEAT-003                           |
| Go to dashboard           | Not in this feature; comes with FEAT-005                                               | No placeholder pages (CLAUDE.md)                                                        |
| Venue & location row      | Shows the onboarding location (`weddings.city`); no separate venue field               | Human's request 2026-11-22                                                              |
| Header                    | Updated Stitch header; logo unchanged; mobile menu holds name, email, Log out only     | Human's request 2026-11-22; no other pages to link to yet                               |
| Form reuse                | One `WeddingForm` with create / edit modes                                             | Same fields and rules; no duplicated validation                                         |

## 6. Develop

- [x] D1 `FORBIDDEN` (403) in `errors.ts`
- [x] D2 `updateWeddingSchema` + `weddingIdParamsSchema` (shared field rules)
- [x] D3 `updateWedding()` (membership check, `$set` / `$unset`, slug untouched)
- [x] D4 `PATCH /api/weddings/[weddingId]` route
- [x] D5 `daysUntilWedding()`
- [x] D6 shadcn `dialog`; `WeddingForm` edit mode (changed fields only, `onSaved`)
- [x] D7 `edit-wedding-dialog` component; `wedding-card` preview redesign; strings
- [x] D8a Header: `welcome-shell` redesign, `account-menu`, Log out pill; remove `welcome-card`
- [x] D8 `/welcome` wiring (countdown, dialog, Add wedding location)
- [x] D9 `npm run typecheck` and `npm run build` pass

## 7. QA

- [x] Q1 Browser: `/welcome` preview content and countdown cases (AC-1, AC-2; change the date to tomorrow / today to check)
- [x] Q2 Browser: edit each field, save, card updates, live message; slug unchanged in Atlas (AC-4, AC-5)
- [x] Q3 Clear city → field gone in Atlas, Add wedding location shown and opens dialog on city (AC-3, AC-6)
- [x] Q4 Unchanged save → no request in DevTools Network (AC-7)
- [x] Q5 `curl`: invalid names / date / city, `{}`, extra field → 400; past-date wedding can still change city (AC-8)
- [x] Q6 `curl`: no cookie 401, wrong Origin 403, other user's wedding 403, bad id 400 (AC-9)
- [x] Q7 Accessibility: keyboard only, focus trap and return, mobile width, 200% zoom, screen-reader names (AC-10)
- [x] Q9 Header: desktop avatar + Log out; mobile menu opens/closes with keyboard, Log out works from it; logo unchanged (AC-11, AC-12)
- [x] Q8 Compare with the Stitch desktop and mobile snapshots (with the listed changes)

## 8. Review

- [ ] R1 Folder rules and dependency direction respected (`CLAUDE.md`)
- [ ] R2 Security: membership checked for the path's `weddingId`, Zod on params + body, errors use codes
- [ ] R3 No Tailwind utilities in JSX; strings in `messages/en.json`

## 9. Learning notes

Written by the developer step in `plan/welcome-preview/learning.md`.

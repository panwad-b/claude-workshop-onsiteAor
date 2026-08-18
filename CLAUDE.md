# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

This repository is a Next.js (App Router) barbershop appointment booking app (Thai language), originally migrated from a static single-file HTML prototype ([index.html](index.html), kept for reference — it is no longer the live app). It now has a real backend: bookings persist in Supabase Postgres, reached only through the route handlers under [app/api/](app/api/).

Before changing behaviour, read [CONTEXT.md](CONTEXT.md) for the domain vocabulary (Slot, Slot Grid, Any Barber, Assigned Barber, Lead Time, Booking Window, Phone Suffix, Shop Console) and [docs/adr/](docs/adr/) for the two decisions everything else hangs off. [docs/IMPLEMENTATION-SPEC.md](docs/IMPLEMENTATION-SPEC.md) is the full behaviour spec, including the decision table and what was deliberately left out (notifications, payments, per-barber working hours).

- Next.js 16 (Turbopack), React 19, JavaScript (no TypeScript).
- Data: Supabase Postgres via the `postgres` driver, provisioned through the Vercel Marketplace. No `supabase-js`, no anon/service-role key — see [README.md](README.md) for setup.
- Styling: Tailwind CSS v4 via `@tailwindcss/postcss`, configured in [app/globals.css](app/globals.css) with `@theme` (the `brand`/`mint` color palette) and `@custom-variant dark (&:where(.dark, .dark *));` so `dark:` utilities stay class-based (matching the original prototype's toggle button) instead of Tailwind v4's `prefers-color-scheme` default.
- `Kanit` font is loaded via `next/font/google` in [app/layout.js](app/layout.js) (not the Google Fonts `<link>` tags the prototype used).
- `npm test` runs `node --test` over `lib/server/*.test.js` — unit tests for the pure clock and availability logic only. There is no E2E suite and **no test database**: nothing that touches Postgres is covered by tests, so those paths are only ever verified by running the app.

## Running / testing changes

`npm run dev` (Turbopack) starts the dev server at `http://localhost:3000`. `npm run build`, `npm run lint`, and `npm test` should all pass before considering a change done — this project has ESLint configured (`eslint-config-next`, including the stricter `react-hooks/*` rules), unlike the old prototype.

Local development needs a database connection string: `vercel env pull .env.local` (see [README.md](README.md)). Without one, `/api/services` and `/api/dates` still work but anything touching bookings returns 500 with an explanatory server log — a useful signal that you forgot the env pull, not a bug to chase.

Note for `react-hooks/set-state-in-effect`: the lint rule rejects an effect that calls a `useCallback` containing `setState`. The pattern this codebase uses instead is the fetch inline in the effect with a `cancelled` flag, plus a tick counter (`retryTick` in `BookingFlow`, `reloadTick` in `ShopConsole`) to re-trigger it.

For any change, walk through this checklist in-browser rather than just reading the diff:

- Click through steps 1 → 2 → 3 → 4 → success, then "จองคิวใหม่" (reset) and confirm every field listed in `BookingFlow`'s reset call (the `onReset` handler passed to `SuccessStep`) actually went back to its initial value — a state key added without updating that list leaves stale data after reset.
- If you changed a step's component, confirm every clickable/typeable element has its handler wired via props (`onSelectService`, `onNext`, etc.) — a missed prop is a silently dead button, not a thrown error.
- Toggle dark mode (header button, top right) and re-check the step you touched — this app has no light-only styling, so a class added without its `dark:` pair is a visible bug, not a lint warning.
- Resize to a narrow viewport (below the `sm:` breakpoint) and re-check layout.
- If you touched the info step, deliberately submit with an empty name and an invalid phone number to confirm the error messages and red border states still show and clear correctly.
- Cancel a booking on `/lookup` (code + last 4 phone digits), then re-check that slot on step 2 — it must be available again. Cancellation deletes the slot claims, so a slot that stays greyed out means the release path broke.
- Book with "คนไหนก็ได้" twice into the same slot: the two bookings must come back with **different** barbers on the success screen. A second `409` there means the auto-assign retry is not walking the candidate list.
- Book ทำสีผม (90 min, 3 slots) at 14:00, then re-check that barber's grid: 14:00, 14:30 **and** 15:00 must all be gone, and 13:00 must no longer be offered as the start of another 90-minute service.
- Open `/admin` on a narrow viewport, log in, and switch dates — the console is the view staff actually use on a phone at the counter.

If you can't drive a real browser, at minimum run `npm run build`, `npm run lint`, and `npm test` — but that only proves the code compiles and the pure logic is right, not that booking works end to end; say so explicitly rather than claiming the UI was verified.

The two concurrency behaviours above cannot be checked by clicking fast. Race them from a shell (two different phone numbers, so the per-phone cap is not what produces the second response) and expect exactly one `201` and one `409`:

```bash
BODY='{"serviceId":"cut","barberId":"b1","dateKey":"2026-08-20","time":"14:00","name":"A","phone":"0810000001","note":""}'
BODY2='{"serviceId":"cut","barberId":"b1","dateKey":"2026-08-20","time":"14:00","name":"B","phone":"0810000002","note":""}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/api/bookings -H 'Content-Type: application/json' -d "$BODY"  &
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/api/bookings -H 'Content-Type: application/json' -d "$BODY2" &
wait
```

## Architecture

### Server (`lib/server/`, imported only by route handlers)

- **`clock.js`**: the single source of "now". Everything is pinned to `Asia/Bangkok` via `Intl.DateTimeFormat` — Vercel runs in UTC, so `new Date()` local parts and `toISOString()` both shift the calendar day for requests between 00:00 and 07:00 ICT. Pure; no imports beyond itself.
- **`catalog.js`**: `SERVICES`/`BARBERS` (hard-coded on purpose — a fixed catalogue, not user data), the generated `SLOT_GRID` (10:00–18:00, 30-min steps), `slotCountFor`, `spanFor`, and the 14-day booking window. There is no longer a `TODAY` constant or a seeded-PRNG slot generator; both were deleted when availability became real.
- **`availability.js`**: `computeSlots` is the pure core (given the claimed slots, which start slots are bookable) and is what the tests cover; `getAvailability` is the thin wrapper that loads claims from Postgres.
- **`bookingsDb.js`**: create / read / cancel / list / purge. Availability is deliberately **not** re-checked before inserting — that read would be stale by the time the insert ran. The unique constraint on `booking_slots` is the only thing preventing a double booking, and `createBooking` walks its candidate barbers on a unique violation.
- **`schema.js`**: the DDL, as an array of idempotent statements, applied by the app on its first query behind an advisory lock. This is why deploying needs no migration step. **It is only safe while schema changes stay additive** — never put a destructive or data-moving statement here, because it would run on a cold start. `supabase/migrations/0001_init.sql` mirrors the same DDL for hand-application and `schema.test.js` fails if the two drift.
- **`db.js`**, **`adminAuth.js`**, **`validation.js`**: connection (`prepare: false`, pooler; use `getDb()` rather than `getSql()` so the schema check runs), the shared-password session cookie, and request validation.

### Client

- **`lib/data.js`**: client-side formatting helpers only — `DAY_NAMES`, `MONTH_NAMES`, `STEPS`, `fmtDate`, `fmtDateShort`, `dateFromKey`, `money`. No data generation lives here; the server owns all of that.
- **`lib/api-client.js`**: every `fetch` in the app. `getJson` throws on non-2xx (callers show a retry UI); the POST helpers return `{ ok, status, data }` instead, so callers can branch on 409/429/404 inline rather than catching.
- **`components/BookingFlow.js`** (`'use client'`): owns the entire booking flow's state as one `useState` object (`step`, `serviceId`, `barberId`, `dateKey`, `time`, `name`, `phone`, `note`, `bookingCode`, `assignedBarberId`) and renders the header, `Stepper`, and whichever step component matches `state.step` (1–5, where 5 is the success view). `goStep(n, extra)` merges any passed fields into state and sets the step. Changing the service or the barber clears `time`, because a slot available for one is not necessarily available for the other.
- **`components/BookingLookup.js`**, **`components/ShopConsole.js`**, **`components/ShopHeader.js`**: the `/lookup` and `/admin` pages and the header they share. Both pages are thin `app/*/page.js` wrappers around these clients.
- **`components/steps/*.js`**: one component per step (`ServiceStep`, `DateTimeStep`, `InfoStep`, `ConfirmStep`, `SuccessStep`), each receiving state slices and callbacks as props — this is the pattern to follow when changing a step's markup or behavior. `InfoStep` holds its own local `useState` for the name/phone/note draft and validation-error flags, only lifting values up to `BookingFlow` on back/next.
- **`components/Stepper.js`**, **`components/ThemeToggle.js`**: presentational/self-contained pieces used by `BookingFlow` and the root layout respectively.
- **`app/layout.js`**: root layout — loads the Kanit font, sets metadata, and injects the theme-flash-prevention script via `next/script` (`strategy="beforeInteractive"`), equivalent to the prototype's blocking inline `<script>`.
- **`app/page.js`**: renders `<BookingFlow />`; keep page-level routing concerns (metadata, layout) out of `BookingFlow` itself.

When modifying a step, keep the "step component receives props, calls back up to `BookingFlow`" split intact — don't reach into `BookingFlow`'s state from a step component directly.

Two boundaries worth not crossing by accident:

- **`lib/server/*` must never be imported by a client component.** The browser talks to `/api/*` only; that is what keeps the database credentials server-side (see ADR-0001). `lib/data.js` and `lib/api-client.js` are the client's half.
- **Validation belongs in `lib/server/validation.js` as well as in the component.** `InfoStep`'s checks are for immediate feedback; the route handler's are what actually decide. Adding a rule to only one of the two is the bug.

## Coding style

- 2-space indentation, semicolons on every statement, single quotes for JS strings (double quotes are reserved for JSX attributes).
- `camelCase` for functions, local variables, and component props (`dateKeyOf`, `goStep`, `onSelectService`); `PascalCase` for component names/files (`BookingFlow`, `ServiceStep`); `SCREAMING_SNAKE_CASE` for top-level constants (`SERVICES`, `BARBERS`, `SLOT_GRID`, `DAY_NAMES`, `MAX_ACTIVE_PER_PHONE`); `snake_case` only inside SQL and for raw database rows, mapped to `camelCase` at the edge of `bookingsDb.js`.
- Every Tailwind color/background/border utility needs its `dark:` counterpart in the same class string; there's no separate dark stylesheet, so an omitted `dark:` class is the bug, not a style nit.
- New shared colors/fonts go in the `@theme` block in [app/globals.css](app/globals.css), not inline arbitrary values, so they stay usable as `dark:`-paired utilities.
- User-facing strings (labels, placeholders, errors) are Thai; identifiers, comments, and `console.log` output stay in English. API error codes are machine-readable ASCII (`slot_unavailable`, `too_many_bookings`, `invalid_format`) and are translated to Thai in the components, never on the server.
- **Never log a customer's name, phone number, or note.** Vercel function logs are retained and searchable, and those three fields are personal data under PDPA (decision #9 in the spec). Log the booking code instead — it resolves to the record when someone genuinely needs it.
- Prefer one component per file under `components/`; don't fold new steps back into a single monolithic file.

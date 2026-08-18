# Implementation Spec — Real persistence on Vercel

Target: turn the barbershop booking UI into a deployed, data-persisting app on
Vercel backed by Supabase Postgres.

Read [CONTEXT.md](../CONTEXT.md) first — the domain terms used throughout this
document (Slot, Slot Grid, Any Barber, Assigned Barber, Lead Time, Booking
Window, Phone Suffix, Shop Console) are defined there and are not re-explained
here. Read [ADR-0001](adr/0001-supabase-postgres-behind-next-api-routes.md) and
[ADR-0002](adr/0002-availability-derived-from-booking-slots.md) for why the
store and the Slot model are the way they are.

This project runs Next.js 16. See [AGENTS.md](../AGENTS.md): APIs differ from
older versions — read `node_modules/next/dist/docs/` before writing middleware,
cookie, or route-handler code rather than relying on memory.

---

## 0. Decisions taken (veto by number)

The user chose #1 and delegated the rest. Every line below is a decision that
can be reversed cheaply *now* and expensively later — object by number before
implementation starts.

| # | Question | Decision | Why |
|---|---|---|---|
| 1 | Data store | **Supabase Postgres via Vercel Marketplace** | user's choice; credentials injected into the Vercel project automatically |
| 2 | Unit of capacity | **Per-Barber, 1 Booking per Slot** | the UI already sells Barbers as named individuals |
| 2b | Meaning of Any Barber | **Auto-assign a free Barber at confirmation** | leaving it unresolved knowingly oversells |
| 3a | Time source | **Real time, pinned to `Asia/Bangkok`** | Vercel runs UTC; unpinned, dates shift for requests between 00:00–07:00 ICT |
| 3b | Multi-Slot Services | **In scope** — a 90-min Service claims 3 Slots | otherwise ทำสีผม double-books a Barber on day one |
| 4 | Shop Console access | **One shared password from an env var** | per-staff accounts only pay off with per-Barber permissions or an audit trail, neither of which is wanted |
| 5 | Customer self-service | **Look up and cancel** with Booking Code + Phone Suffix | cancellation is what returns Slots to the pool; without it the calendar only fills up |
| 6 | Access path | **Browser → Next.js API routes → Postgres** | span/assignment logic cannot be expressed as RLS policies |
| 7 | Notifications (LINE/SMS) | **Out of scope** | needs a LINE OA or an SMS provider with a registered Thai sender ID — an account and billing decision, not a coding one. The success screen and the Booking Code are the receipt. |
| 8 | Abuse control | **Max 3 Confirmed Bookings per phone number within the Booking Window** → `429` | one rule, enforced in the insert transaction under a per-phone advisory lock (§3), no extra table, no edge config. Serverless makes in-memory rate limiting useless. |
| 9 | PDPA | **Consent line on the info step; 90-day purge; never log name or phone** | name + phone are personal data under PDPA; keeping them forever with no notice is the actual exposure |
| 10 | Tests | **`node:test` unit tests for the pure Slot functions only** | no runner exists today; adding Vitest/Jest to test three pure functions is not worth the config. The in-browser checklist in CLAUDE.md stays the acceptance path. |
| 11 | Migrations | **The app creates its own schema on first query** (`lib/server/schema.js`), advisory-locked and idempotent; `supabase/migrations/0001_init.sql` keeps the same DDL pasteable, with a test guarding against drift | deploying then needs no manual step at all: provision, set env vars, deploy. A migration CLI and its auth buys nothing at this size. Revisit the moment a change is not additive — a destructive migration must never run itself. |

### Explicitly not built

Payments; recurring or multi-Service bookings; waitlists; per-Barber working
hours, days off, or holidays (every Barber is available every day 10:00–18:00);
editing a Booking (cancel and rebook instead); any notification channel;
internationalisation (UI stays Thai).

---

## 1. Environment and provisioning

Provision from the **Vercel dashboard → Storage → Supabase (Marketplace)**, not
from supabase.com. Vercel injects the connection variables into the project's
environments; do not create them by hand.

**Verify the injected names in the Vercel dashboard before writing code** — the
Marketplace integration's variable set has changed between versions. Expect a
pooled `POSTGRES_URL` and a direct `POSTGRES_URL_NON_POOLING`, alongside
`SUPABASE_URL` and the anon / service-role keys. Read the connection string from
`POSTGRES_URL`, falling back to `SUPABASE_DB_URL`, and fail fast with a clear
message if neither is set.

**Nothing has to be copied out of Supabase by hand.** Because the app speaks
Postgres directly rather than through `supabase-js` (ADR-0001), the anon and
service-role keys are never read — the connection string is the only credential,
and Vercel injects it. Ignore the `SUPABASE_*` variables entirely.

The app must connect through the **Supavisor transaction pooler (port 6543)**,
never the direct connection (5432) — serverless functions exhaust direct
connections under load. Confirm the port in the injected URL; if it points at
5432, use the pooled variable instead.

Variables to add manually:

| Name | Purpose |
|---|---|
| `ADMIN_PASSWORD` | the single Shop Console password |
| `ADMIN_SESSION_SECRET` | HMAC key for signing the Console session cookie; 32+ random bytes |
| `CRON_SECRET` | shared secret the retention cron sends as a bearer token |

Local development: `vercel link` then `vercel env pull .env.local`. `.env*` is
already gitignored.

Add `postgres` to dependencies. Remove nothing else from `package.json`.

**Deployment note to carry forward:** Supabase free-tier projects pause after
roughly a week of inactivity. The first request after a pause is slow or fails.
That is expected behaviour for this tier, not a bug to debug.

---

## 2. Database

The DDL below lives in `lib/server/schema.js` as an array of statements and is
applied by the app itself on its first database query — deploying therefore has no
manual migration step. `supabase/migrations/0001_init.sql` holds the identical DDL
in pasteable form for review or hand-application, and `lib/server/schema.test.js`
fails if the two drift apart.

Every statement is idempotent, and the whole batch runs inside a transaction
holding `pg_advisory_xact_lock` on a fixed key — two cold starts hitting an empty
database at the same moment would otherwise race, since `create table if not
exists` is not immune to a concurrent create of the same name. The promise is
memoised per process and cleared on failure, so a transient error retries on the
next request instead of caching a broken state.

**This only stays safe while schema changes are additive.** A destructive or
data-moving migration must never run itself on a cold start; at that point move to
real, ordered migrations applied deliberately.

```sql
create table if not exists bookings (
  id                   bigint generated always as identity primary key,
  booking_code         text        not null unique,
  service_id           text        not null,
  requested_barber_id  text        not null,
  barber_id            text        not null,
  date_key             date        not null,
  start_slot           text        not null,
  slot_count           integer     not null check (slot_count >= 1),
  customer_name        text        not null,
  phone                text        not null,
  note                 text        not null default '',
  status               text        not null default 'confirmed'
                                   check (status in ('confirmed', 'cancelled')),
  created_at           timestamptz not null default now(),
  cancelled_at         timestamptz
);

create table if not exists booking_slots (
  booking_id  bigint not null references bookings (id) on delete cascade,
  barber_id   text   not null,
  date_key    date   not null,
  slot_label  text   not null,
  primary key (booking_id, slot_label),
  unique (barber_id, date_key, slot_label)
);

create index if not exists booking_slots_day_idx on booking_slots (date_key, barber_id);
create index if not exists bookings_phone_idx    on bookings (phone, date_key)
                                                 where status = 'confirmed';
create index if not exists bookings_day_idx      on bookings (date_key)
                                                 where status = 'confirmed';

alter table bookings      enable row level security;
alter table booking_slots enable row level security;
-- Deliberately no policies: only the service role reaches these tables (ADR-0001).
```

Notes that matter:

- `barber_id` is the **Assigned Barber** and is always concrete — never `'any'`.
  `requested_barber_id` is what the customer picked and *may* be `'any'`.
- `booking_slots` rows are the claim. Cancelling **deletes** them; the
  `bookings` row stays with `status = 'cancelled'`. That is why no unique index
  needs a `where status` clause.
- `SERVICES` and `BARBERS` stay hard-coded in `lib/server/catalog.js`. They are
  a fixed catalogue, not user data; putting them in Postgres would add a
  migration to every price change with no benefit.

---

## 3. Domain rules (implement exactly)

**Slot Grid** — `10:00, 10:30, …, 17:30, 18:00` (17 labels). Generate it; do not
hard-code the list.

**Booking Window** — `[todayBangkok, todayBangkok + 13]`, 14 date keys.

**Bangkok time** — every "now" derives from one helper. Never call `new Date()`
and read local parts off it, and never use `toISOString()` to build a date key.

```js
// lib/server/clock.js
const TZ = 'Asia/Bangkok';

export function todayKey(now = new Date()) {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

export function nowMinutes(now = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now).split(':');
  return Number(h) * 60 + Number(m);
}
```

**Lead Time** — 30 minutes. A Slot on *today* is unavailable when
`slotMinutes < nowMinutes() + 30`. It never affects future dates. At 23:50 ICT
every Slot today is already past, so today shows nothing available and tomorrow
is the first bookable date — correct, and no special case is needed to get it.

**Span** — `slotCount = ceil(service.duration / 30)`. The span is the
`slotCount` consecutive Slot Grid labels starting at the chosen Slot. If the
grid runs out before the span completes, that start Slot is **unavailable**
(closing-time rule): a 90-minute Service cannot start at 17:30 or 18:00.

**Availability** for `(dateKey, barberId, serviceId)`:

1. Reject unless `dateKey` is in the Booking Window, `serviceId` is a real
   Service, and `barberId` is a real Barber id or `'any'`.
2. Load claimed `slot_label`s from `booking_slots` for that `date_key`, grouped
   by `barber_id`.
3. Candidate Barbers = `[barberId]`, or all concrete Barbers when `'any'`.
4. A start Slot is available when the Lead Time rule passes **and** at least one
   candidate has the whole span inside the grid with none of its labels claimed.

**Confirmation** (`POST /api/bookings`):

1. Validate. Compute `slotCount` and the span.
2. Candidate list: the requested Barber, or all concrete Barbers in catalogue
   order when `'any'`.
3. For each candidate, in a transaction: insert the `bookings` row, then insert
   every `booking_slots` row. A unique violation from `booking_slots` means
   another request won that Barber — roll back and try the next candidate.
   Exhausting the list → `409 slot_unavailable`.
4. A unique violation on `booking_code` is a *different* failure: regenerate the
   code and retry the same candidate, up to 5 times.

The per-phone cap (decision #8) is checked inside the same transaction as the
insert, **behind a per-phone advisory lock**. The lock is not optional: under
READ COMMITTED, a `select count(*)` — whether run separately or as a subquery in
the INSERT — reads the snapshot from the start of the statement, so two
simultaneous requests from one phone both see 2 and both insert. Take the lock as
the transaction's first statement:

```sql
select pg_advisory_xact_lock(hashtext($phone));
```

It releases on commit or rollback, and different phone numbers hash to different
keys so they never contend. Then the guarded insert:

```sql
insert into bookings (booking_code, service_id, requested_barber_id, barber_id,
                      date_key, start_slot, slot_count, customer_name, phone, note)
select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
where (select count(*) from bookings
       where phone = $9 and status = 'confirmed' and date_key >= $11) < 3
returning *;
```

Zero rows returned means the cap was hit → roll back and respond
`429 too_many_bookings`. Distinguish that from `409`: the cap is checked on the
*first* candidate only, since a phone at its limit will fail identically for
every Barber.

Use a separate transaction per candidate, or a savepoint per candidate — either
is fine. What must not happen is a failed candidate leaving a `bookings` row
behind.

**Cancellation** — set `status = 'cancelled'` and `cancelled_at = now()`, and
`delete from booking_slots where booking_id = $1`. Reject when already
cancelled, or when the appointment's start time has already passed in Bangkok
time.

Check in this order on the customer endpoint: **Phone Suffix first, state
second.** A wrong `phone4` must return `404` before any `already_cancelled` or
`too_late` branch runs — otherwise those responses tell an attacker holding a
guessed Booking Code that the code is real. Authenticate, then decide.

---

## 4. Server modules

| File | Change |
|---|---|
| `lib/server/schema.js` | **new.** The DDL as an array of statements plus `ensureSchema(sql)` — memoised per process, advisory-locked, idempotent (§2). |
| `lib/server/db.js` | **new.** Reads the connection URL (§1), exports a module-scope `postgres(url, { prepare: false })` instance. `prepare: false` is mandatory — the transaction pooler rejects prepared statements, and it fails only under concurrency. Do **not** set `max: 1`: a one-connection pool serializes the whole instance, and the candidate transactions in §3 would block the availability query in the same request. Leave the pool size at its default. `getDb()` is the handle queries should use: same client, schema guaranteed. |
| `lib/server/clock.js` | **new.** `todayKey`, `nowMinutes`, plus `slotToMinutes('HH:MM')` and `addDaysToKey(key, n)`. Pure and dependency-free — this is what §8's unit tests cover. |
| `lib/server/catalog.js` | Keep `SERVICES`, `BARBERS`, `getService`, `getBarber`. **Delete `TODAY` and the seeded-PRNG `buildTimeSlots`** — its long comment about deterministic slots is now obsolete and must go with it. Rewrite `buildDateKeys`/`isValidDateKey` on top of `todayKey()`. Add `SLOT_GRID` (generated), `CONCRETE_BARBERS` (`BARBERS` minus `any`), and `slotCountFor(serviceId)`. |
| `lib/server/availability.js` | **new.** `getAvailability({ dateKey, barberId, serviceId })` → `{ slots: [{ label, available }] }`, implementing §3. One query, then arithmetic. |
| `lib/server/bookingsDb.js` | **rewrite.** Drop `node:sqlite`, `fs`, `path`, and the `data/` directory entirely. Keep the `BK-` + 6 uppercase hex code format and the row→camelCase mapping shape. Export `createBooking`, `getBookingByCode`, `cancelBooking`, `listBookingsForDate`, `purgeOlderThan`. |
| `lib/server/adminAuth.js` | **new.** `verifyPassword` using `crypto.timingSafeEqual`; `issueSession()` / `isValidSession()` / `requireSession()` over an HMAC-signed, `httpOnly`, `sameSite=lax`, `secure` cookie carrying only an expiry. No session table. Auth is checked inside the admin route handlers, not in a `proxy.js` — Next 16 renamed `middleware.js`, and only a few routes need the check. |
| `lib/server/validation.js` | **new.** `validateBookingRequest` (the rules in §5) and `matchesPhoneSuffix`. Split out so the same rules are not restated in each route handler. |

Delete the `data/` directory and drop the `/data` entry from `.gitignore` — the
SQLite file it referred to no longer exists.

---

## 5. API contract

All routes keep `export const runtime = 'nodejs'` and
`export const dynamic = 'force-dynamic'`.

Error bodies are one of `{ "errors": { field: code } }` (validation) or
`{ "error": code }` (everything else). Codes are machine-readable ASCII; the
Thai text lives in the components.

| Method | Path | Request | Success | Failures |
|---|---|---|---|---|
| GET | `/api/services` | — | `200` `Service[]` | — |
| GET | `/api/barbers` | — | `200` `Barber[]` | — |
| GET | `/api/dates` | — | `200` `{ today, dateKeys }` | — |
| GET | `/api/availability/:dateKey` | **query `barberId`, `serviceId` (both required)** | `200` `{ dateKey, barberId, serviceId, slots }` | `400 invalid_date` \| `400 invalid_barber` \| `400 invalid_service` |
| POST | `/api/bookings` | `{ serviceId, barberId, dateKey, time, name, phone, note }` | `201` `Booking` | `400 { errors }` \| `409 slot_unavailable` \| `429 too_many_bookings` |
| GET | `/api/bookings/:code` | **query `phone4` (required)** | `200` `Booking` | `404 not_found` |
| POST | `/api/bookings/:code/cancel` | `{ phone4 }` | `200` `Booking` | `404 not_found` \| `409 already_cancelled` \| `409 too_late` |
| POST | `/api/admin/login` | `{ password }` | `204` + session cookie | `401 invalid_password` |
| POST | `/api/admin/logout` | — | `204` | — |
| GET | `/api/admin/bookings` | query `dateKey` | `200` `{ dateKey, bookings }` | `401 unauthorized` \| `400 invalid_date` |
| POST | `/api/admin/bookings/:code/cancel` | — | `200` `Booking` | `401` \| `404` \| `409` |
| POST | `/api/cron/purge` | `Authorization: Bearer $CRON_SECRET` | `200` `{ deleted }` | `401 unauthorized` |

### Breaking changes to already-built routes

- `GET /api/availability/:dateKey` **now requires `barberId` and `serviceId`**.
  Availability is a function of all three (ADR-0002); the current
  barber-agnostic response cannot express the answer.
- `GET /api/bookings/:code` **now requires `phone4`**. A Booking Code is short
  enough to guess and the record contains a name and a phone number. Return
  `404` — not `403` — on a mismatch, so the endpoint is not an oracle for which
  codes exist.
- `POST /api/bookings` gains `429`, and its response body gains `barberId`
  (Assigned Barber), `requestedBarberId`, `slotCount`, and `status`.

### Booking shape (all responses)

```json
{
  "bookingCode": "BK-1A2B3C",
  "serviceId": "color",
  "requestedBarberId": "any",
  "barberId": "b2",
  "dateKey": "2026-08-20",
  "time": "14:00",
  "slotCount": 3,
  "name": "…",
  "phone": "0812345678",
  "note": "",
  "status": "confirmed",
  "createdAt": "2026-08-18T07:11:04.201Z"
}
```

`GET /api/admin/bookings` returns this shape too, sorted by `time` ascending,
including cancelled ones (the Console shows them struck through).

### Validation rules

`name` non-empty after trim, ≤ 80 chars. `phone` matches `/^0\d{9}$/` after
trim. `note` ≤ 300 chars, trimmed, defaults to `''`. `serviceId` in `SERVICES`.
`barberId` in `BARBERS` (`'any'` allowed on input only). `dateKey` in the
Booking Window. `time` in the Slot Grid. `phone4` exactly 4 digits.

Validation runs server-side regardless of what the client checked. Existing
field codes (`required`, `invalid_format`, `invalid`) stay as they are.

---

## 6. Client changes

The step-component split stays exactly as CLAUDE.md describes: state lives in
`BookingFlow`, steps receive props and call back up.

| File | Change |
|---|---|
| `lib/api-client.js` | `fetchAvailability(dateKey, { barberId, serviceId })` builds the query string. Add `lookupBooking(code, phone4)` and `cancelBooking(code, phone4)`, both returning the same `{ ok, status, data }` discriminated result `createBooking` uses — do not let them throw on 4xx. |
| `components/BookingFlow.js` | `INITIAL_STATE` gains `assignedBarberId: null`. **Add it to the `onReset` object passed to `SuccessStep`** — CLAUDE.md's checklist calls out that a state key added without updating that list leaves stale data after reset. Pass `barberId` and `serviceId` down to `DateTimeStep`. When the user goes back to step 1 and changes the Barber or Service, clear `time` — a Slot chosen for one Barber may not be available for another. |
| `components/steps/DateTimeStep.js` | `slotsCache` is currently keyed by `dateKey` alone ([DateTimeStep.js:8](../components/steps/DateTimeStep.js#L8)) — key it by `` `${dateKey}|${barberId}|${serviceId}` `` instead, or the grid goes stale the moment the Barber changes. Accept `barberId`/`serviceId` props and pass them to `fetchAvailability`. Keep the existing skeleton, error, and retry states. |
| `components/steps/InfoStep.js` | Add the PDPA consent line (§7) under the phone field. |
| `components/steps/ConfirmStep.js` | `onConfirmed(result.data)` — the whole Booking, not just the code, so the success screen can name the Assigned Barber. Add a `429` branch: `"คุณมีคิวที่จองไว้ครบตามจำนวนที่กำหนดแล้ว กรุณายกเลิกคิวเดิมก่อนจองใหม่"`. Keep the existing 409/400/network messages. |
| `components/steps/SuccessStep.js` | When `requestedBarberId === 'any'`, show which Barber was assigned: `"ช่างที่ได้รับมอบหมาย: {barber.name}"`. Add a link to the lookup page with the code prefilled. |
| `app/lookup/page.js` + `components/BookingLookup.js` | **new.** Booking Code + Phone Suffix form → Booking detail → cancel with an inline confirm step. The page is a thin server wrapper (metadata + a `Suspense` boundary, which `useSearchParams` requires); the client component holds the form. |
| `app/admin/page.js` + `components/ShopConsole.js` | **new.** Password form when unauthenticated; otherwise a date picker over the Booking Window and that day's Bookings, each with a cancel button. Cancelled ones stay visible, struck through. The page sets `robots: { index: false }`. |
| `components/ShopHeader.js` | **new.** The logo/title/theme-toggle header, shared by the two standalone pages so they don't drift from the booking flow's. |

`lib/data.js` needs no change — it holds only formatting helpers
(`fmtDate`, `dateFromKey`, `money`, `DAY_NAMES`, `MONTH_NAMES`, `STEPS`) and
already contains no date generation.

**Every new Tailwind class needs its `dark:` pair in the same class string.**
Two brand-new pages is where this rule is most likely to be broken; CLAUDE.md is
explicit that an omitted `dark:` is a bug, not a style nit.

---

## 7. PDPA and retention (decision #9)

Under the phone field in `InfoStep`:

> ข้อมูลชื่อและเบอร์โทรของคุณจะถูกใช้เพื่อยืนยันการจองเท่านั้น และจะถูกลบออกจากระบบภายใน 90 วันหลังวันนัดหมาย

Never write `name`, `phone`, or `note` to `console.log` or to an error message —
Vercel function logs are retained and searchable. Log `bookingCode` instead;
it resolves to the record when someone genuinely needs it.

`POST /api/cron/purge` deletes `bookings` rows with
`date_key < todayKey() - 90 days` (cascade removes any leftover slot rows).
Schedule it daily in `vercel.json`:

```json
{ "crons": [{ "path": "/api/cron/purge", "schedule": "0 19 * * *" }] }
```

`0 19 * * *` UTC is 02:00 ICT. The route must reject any request whose
`Authorization` header is not `Bearer ${process.env.CRON_SECRET}`. Vercel's Hobby
plan allows daily crons only — do not schedule it more often.

---

## 8. Tests (decision #10)

`node --test` over `lib/server/*.test.js`. Add `"test": "node --test"` to
scripts. No new dependency, no config file.

Cover the pure functions only — everything in `clock.js`, plus
`availability.js` driven by an injected set of claimed Slots rather than a
database:

- `todayKey` / `nowMinutes` return Bangkok values for a UTC instant that falls
  on the previous ICT day (e.g. `2026-08-18T18:30:00Z` → `2026-08-19`).
- Slot Grid is 17 labels, `10:00` first, `18:00` last.
- `slotCountFor('color')` is 3; `slotCountFor('shave')` is 1.
- A 90-minute Service cannot start at `17:30` or `18:00`.
- A Barber with `11:00` claimed has `10:00` available for a 30-min Service but
  unavailable for a 90-min one.
- `'any'` reports a Slot available while one Barber is free and unavailable once
  all three are claimed.
- Lead Time hides `10:00` and `10:30` when "now" is 10:05 today, and hides
  neither on tomorrow's date.

Do **not** write tests that hit Supabase. There is no test database, and one is
not in scope.

---

## 9. Docs to update as part of this work

- **`CLAUDE.md`** — the "Project overview" still says *"All data is still mocked
  client-side; there is no backend"*, which is already false and will be more so.
  Rewrite the overview, add the Supabase/env setup to "Running / testing
  changes", and extend the in-browser checklist with: cancel a Booking then
  confirm its Slot is bookable again; book `'any'` twice into the same Slot and
  confirm the second gets a different Barber; check the Shop Console on a phone
  viewport.
- **`README.md`** — deploy steps: provision Supabase from the Vercel Marketplace,
  run `0001_init.sql`, set the three manual env vars, deploy.
- **`CONTEXT.md`** — add any term that turns out to be missing while
  implementing. It is a glossary; keep implementation detail out of it.

---

## 10. Suggested order

1. `db.js`, `clock.js`, migration SQL. Verify a connection from `next dev`
   against the pooled URL before writing anything else — a wrong port or a
   missing `prepare: false` will otherwise surface much later as a concurrency
   bug.
2. Rework `catalog.js`; delete `TODAY` and the PRNG.
3. `availability.js` + its unit tests. **The whole feature is wrong if this is
   wrong**, and it is the only part testable without a browser.
4. `bookingsDb.js` rewrite: create with candidate retry, get, cancel, list,
   purge.
5. Wire the customer routes (`availability`, `bookings`, `bookings/:code`,
   `cancel`). Verify with `curl` before touching the UI.
6. Client updates in §6, then the lookup page.
7. `adminAuth.js`, admin routes, Console page.
8. Cron route + `vercel.json`.
9. Docs (§9).
10. `npm run build` and `npm run lint` must both pass. Then walk CLAUDE.md's
    in-browser checklist — the build passing proves compilation, not that
    booking works. Say which one you actually did.

## 11. Acceptance

- Two browsers confirming the same Barber, date, and Slot: one gets `201`, the
  other `409`, and the database holds exactly one claim.
- Two concurrent `'any'` Bookings on the same Slot get two *different* Assigned
  Barbers.

The two concurrency criteria cannot be checked by clicking — race them from a
shell against `next dev` (use two *different* phone numbers so decision #8's cap
is not what produces the second response):

```bash
BODY='{"serviceId":"cut","barberId":"b1","dateKey":"2026-08-20","time":"14:00","name":"A","phone":"0810000001","note":""}'
BODY2='{"serviceId":"cut","barberId":"b1","dateKey":"2026-08-20","time":"14:00","name":"B","phone":"0810000002","note":""}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/api/bookings -H 'Content-Type: application/json' -d "$BODY"  &
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/api/bookings -H 'Content-Type: application/json' -d "$BODY2" &
wait
```

Expect exactly `201` and `409`, in either order — never two `201`s, never two
`409`s. Repeat with `"barberId":"any"` and expect `201` and `201` with two
different `barberId` values in the responses. Then confirm in the Supabase table
editor that `booking_slots` holds one row per claim and no orphaned `bookings`
row was left behind by a rolled-back candidate.
- A 90-minute Booking at 14:00 makes 14:00, 14:30, and 15:00 unavailable for
  that Barber, and makes 13:00 unavailable as a start for another 90-minute
  Service.
- Cancelling releases the Slots immediately: the freed Slot reappears as
  available on the next availability fetch.
- Data survives a redeploy and a cold start.
- A fourth Booking on one phone number within the window returns `429`.
- `GET /api/bookings/:code` with a wrong `phone4` returns `404`.
- The Shop Console rejects a wrong password and shows the day's queue with a
  right one.

/* ---------------- Schema bootstrap (server-only) ---------------- */
// The app creates its own tables on first use, so deploying needs no manual
// migration step: provision the database, set the env vars, deploy. Every
// statement is idempotent, so running it against an existing database is a no-op.
//
// supabase/migrations/0001_init.sql holds the same DDL in pasteable form for
// anyone who would rather review and run it by hand. schema.test.js asserts the
// two do not drift.

// One lock key, chosen arbitrarily and never reused elsewhere. Two cold starts
// hitting an empty database at the same moment would otherwise race: `create
// table if not exists` is not immune to a concurrent create of the same name.
const SCHEMA_LOCK_KEY = 727_181_001;

export const SCHEMA_STATEMENTS = [
  `create table if not exists bookings (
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
  )`,

  // The unique constraint here is the entire no-double-booking rule. Cancelling
  // DELETEs these rows, which is why it needs no `where status = 'confirmed'`.
  `create table if not exists booking_slots (
    booking_id  bigint not null references bookings (id) on delete cascade,
    barber_id   text   not null,
    date_key    date   not null,
    slot_label  text   not null,
    primary key (booking_id, slot_label),
    unique (barber_id, date_key, slot_label)
  )`,

  `create index if not exists booking_slots_day_idx on booking_slots (date_key, barber_id)`,

  `create index if not exists bookings_phone_idx on bookings (phone, date_key)
    where status = 'confirmed'`,

  `create index if not exists bookings_day_idx on bookings (date_key)
    where status = 'confirmed'`,

  // RLS on with no policies at all: only the connection used by these route
  // handlers reaches the tables, so a leaked anon key gets nothing. The Supabase
  // dashboard flags "RLS enabled but no policies" — that warning is the intended
  // state, not something to fix.
  `alter table bookings enable row level security`,

  `alter table booking_slots enable row level security`,
];

let ready = null;

/**
 * Runs the DDL once per process. Concurrent callers share one promise; a failure
 * clears it so the next request retries rather than caching a broken state.
 */
export function ensureSchema(sql) {
  if (!ready) {
    ready = sql
      .begin(async tx => {
        await tx`select pg_advisory_xact_lock(${SCHEMA_LOCK_KEY})`;
        for (const statement of SCHEMA_STATEMENTS) {
          await tx.unsafe(statement);
        }
      })
      .catch(err => { ready = null; throw err; });
  }
  return ready;
}

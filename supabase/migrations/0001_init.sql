-- 0001_init.sql
--
-- OPTIONAL. The app creates these tables itself on its first database query
-- (lib/server/schema.js), so deploying needs no manual migration step. This file
-- is the same DDL in pasteable form, for reviewing the schema or running it by
-- hand in the Supabase SQL editor. lib/server/schema.test.js fails if the two
-- ever drift apart.
--
-- Two tables on purpose: `bookings` is the customer-facing record, `booking_slots`
-- is the claim on a barber's time. One row per 30-minute slot is what lets a plain
-- UNIQUE constraint catch overlapping bookings of any length.
-- See docs/adr/0002-availability-derived-from-booking-slots.md.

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
  -- The whole no-double-booking rule, in one line. Cancelling DELETEs these
  -- rows, so no `where status = 'confirmed'` clause is needed here.
  unique (barber_id, date_key, slot_label)
);

create index if not exists booking_slots_day_idx on booking_slots (date_key, barber_id);

create index if not exists bookings_phone_idx on bookings (phone, date_key)
  where status = 'confirmed';

create index if not exists bookings_day_idx on bookings (date_key)
  where status = 'confirmed';

-- RLS on with no policies at all: only the service role used by the route
-- handlers reaches these tables. A leaked anon key gets nothing.
alter table bookings      enable row level security;
alter table booking_slots enable row level security;

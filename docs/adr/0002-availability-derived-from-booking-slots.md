# 2. Availability is derived from claimed Slots, one row per Slot

Date: 2026-08-18

## Status

Accepted

## Context

Availability in the current code is fiction. `buildTimeSlots(dateKey)` in
`lib/server/catalog.js` seeds a PRNG from the date string and marks roughly 28%
of Slots unavailable. It is deterministic, so it looks stable across reloads,
but it has no relationship to what has been booked: confirming a Booking does
not make its Slot unavailable, and the same Slot can be sold without limit. For
a system meant to run a real shop this is the central defect, not a rough edge.

Making Availability real forces three questions at once:

**What is the unit of capacity?** Per-Barber (each Barber, one Booking per Slot)
or shop-wide (N chairs, Barber is a preference)? The UI has always presented
Barber as a first-class choice with names, ratings and specialities, so
per-Barber matches what the product already promises.

**What does Any Barber mean?** Either it stays unresolved in storage — the shop
sorts it out on the day — or the system picks a free Barber at confirmation
time. Leaving it unresolved is closer to the literal Thai copy ("ให้ทางร้าน
จัดให้"), but it means an Any Booking consumes nobody's capacity, so N Any
Bookings can pile onto a Slot where only one Barber is actually free. The system
would be knowingly overselling.

**What about Services longer than one Slot?** ทำสีผม is 90 minutes on a 30-minute
grid. If a Booking is a single row keyed by its start time, a 90-minute Booking
at 10:00 does not collide with a 30-minute Booking at 10:30 — a plain unique
constraint on `(barber, date, time)` cannot see the overlap. Enforcing spans
with a single row needs either an exclusion constraint over ranges
(`btree_gist`) or serializable transactions.

## Decision

Availability is computed from claimed Slots. Capacity is per-Barber, exactly one
Booking per Barber per Slot.

A Booking that spans multiple Slots writes **one row per Slot** into a separate
`booking_slots` table carrying `UNIQUE (barber_id, date_key, slot_label)`. The
`bookings` row holds the customer-facing record; `booking_slots` holds the
claim. Overlap becomes an ordinary unique violation on one of the span's rows.

Any Barber is resolved to a concrete Assigned Barber inside the same transaction
that claims the Slots. Candidates are tried in order; a unique violation means
another request won that Barber, so the next candidate is tried, and the request
fails with `slot_unavailable` only when every candidate is taken.

Cancelling flips `bookings.status` to `cancelled` and **deletes** that Booking's
`booking_slots` rows.

## Consequences

One database constraint enforces the entire no-double-booking rule, for every
Service length, without range types, extensions, or a serializable isolation
level. Availability for a date is one query — the claimed Slot Labels for that
date — and the rest is arithmetic on the Slot Grid.

Deleting Slot rows on cancellation is what keeps the constraint simple: a
cancelled Booking holds nothing, so the same Slot can be claimed again with no
partial index and no `WHERE status = 'confirmed'` anywhere. The Booking row
survives for history; only its claim disappears.

Resolving Any Barber at confirmation means the customer is told which Barber
they got, and the shop loses the freedom to reshuffle silently — the Booking now
names a person. This is a deliberate trade of flexibility for not overselling.
The customer's original request is stored alongside the resolution, so the shop
can still see that the customer did not care who they got, and reassign
knowingly.

Retrying across candidates makes a contended Any Booking cost up to one
transaction attempt per Barber. With three Barbers this is irrelevant; with
thirty it would want an ordering or advisory-lock strategy instead.

The seeded-PRNG algorithm and the `available` flag it produced are deleted. A
Slot's availability now depends on which Barber and which Service is being asked
about, so the barber-agnostic availability response the API currently returns
cannot express the answer and has to grow parameters.

# CONTEXT

Glossary for the barbershop booking domain. Terms here are the canonical names —
code, API fields, and conversation should all use them. No implementation
details live in this file; see `docs/adr/` for decisions and
`docs/IMPLEMENTATION-SPEC.md` for how it is built.

## Shop Hours

The window during which the shop accepts appointments: **10:00–18:00**, every
day, no weekly closures. The last appointment may *start* at a time that lets it
finish by closing — a Service longer than the remaining time cannot start.

## Slot

A 30-minute unit of a Barber's day. Identified by a **Slot Label** (`"HH:MM"`,
e.g. `"14:30"`). Slots are the atomic unit of capacity: one Barber can occupy
one Slot with at most one Booking.

## Slot Grid

The full ordered list of Slot Labels a day contains, derived from Shop Hours:
`10:00, 10:30, … , 17:30, 18:00`. Identical every day. A Slot Label outside the
grid does not exist — it is not "unavailable", it is invalid.

## Service

What the customer is booking (ตัดผม, ทำสี, …). Carries a **Duration** in
minutes. Duration is not cosmetic: it determines how many consecutive Slots a
Booking occupies (`ceil(duration / 30)`).

## Barber

A named person who performs Services. Every Barber has capacity of exactly one
Booking per Slot. There is no shop-wide chair count — capacity is always
per-Barber.

## Any Barber

The customer-facing choice "คนไหนก็ได้". It is a **request**, not a Barber. A
Booking is never stored against "any": at confirmation the system resolves it to
an **Assigned Barber** — a real Barber who is free for the whole span. The
customer's original request is preserved separately from the resolution, so
"asked for anyone, got ช่างเอ็ม" and "asked for ช่างเอ็ม" stay distinguishable.

## Availability

Whether a given Slot Label can be the **start** of a Booking. It is always
relative to a triple — (date, Barber, Service) — never a property of a Slot on
its own, because Duration decides how many following Slots must also be free.
Availability is *derived* from existing Bookings; it is never stored.

A start Slot is available when all of these hold:

- every Slot the Duration spans exists in the Slot Grid (does not run past
  closing), and
- no Confirmed Booking for that Barber occupies any of those Slots, and
- the start time is at least the Lead Time away from now.

For Any Barber, a Slot is available when at least one Barber satisfies the
above.

## Booking Window

The range of dates open for booking: today plus the next 13 days (14 days
total), in shop-local time. A date outside the window is invalid, not full.

## Lead Time

The minimum notice before an appointment can start — **30 minutes**. It is what
makes today's already-passed and imminent Slots unavailable. Only today's Slots
are ever affected by it.

## Booking

One customer's claim on a Barber for a span of consecutive Slots on one date,
plus the contact details needed to honour it. A Booking is **Confirmed** or
**Cancelled**; there is no pending or held state — a Booking exists only once it
is Confirmed.

## Booking Code

The short human-readable identifier a customer receives (`BK-XXXXXX`) and quotes
to the shop. It is an *identifier*, not a secret: it is short enough to guess,
so it never grants access to a Booking on its own.

## Phone Suffix

The last four digits of the phone number on a Booking. Combined with the Booking
Code, it is what proves a caller is the person who made that Booking. This pair
is the only customer-facing authentication in the system.

## Cancellation

A customer or the shop releasing a Booking. The Booking is retained as
Cancelled — it is not erased — but the Slots it held are released immediately
and become available to others. A Booking whose start time has already passed
cannot be cancelled; it simply stands as history.

## Shop Console

The staff-facing view of the day's Bookings, with the ability to cancel on a
customer's behalf. Access is by a single shared shop password — there are no
individual staff accounts, so the Console cannot attribute an action to a
particular person.

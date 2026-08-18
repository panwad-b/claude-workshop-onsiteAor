/* ---------------- Bookings store (server-only, Postgres) ---------------- */
// Replaces the old node:sqlite file store, which could not survive on Vercel.
// See docs/adr/0001-supabase-postgres-behind-next-api-routes.md.
//
// The no-double-booking rule lives in ONE place: the unique constraint on
// (barber_id, date_key, slot_label) in booking_slots. Nothing here re-checks
// availability before inserting — that read would be stale by the time the
// insert ran. We attempt the claim and let the constraint arbitrate.

import { randomBytes } from 'node:crypto';

import { getDb } from './db.js';
import { nowMinutes, slotToMinutes, todayKey } from './clock.js';
import { ANY_BARBER_ID, CONCRETE_BARBERS, slotCountFor, spanFor } from './catalog.js';

// Decision #8: how many confirmed bookings one phone number may hold inside the
// booking window at once.
export const MAX_ACTIVE_PER_PHONE = 3;

const CODE_ATTEMPTS = 5;

/* ---------------- Error discrimination ---------------- */

// Raised when the guarded INSERT matched no rows, i.e. the per-phone cap was hit.
class CapExceeded extends Error {}

function isUniqueViolation(err) {
  return err && err.code === '23505';
}

function isSlotClash(err) {
  return isUniqueViolation(err) && String(err.constraint_name || '').includes('booking_slots');
}

function isCodeClash(err) {
  return isUniqueViolation(err) && String(err.constraint_name || '').includes('booking_code');
}

/* ---------------- Mapping ---------------- */

function generateBookingCode() {
  return 'BK-' + randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
}

// `date_key` is a Postgres `date`; the driver hands back a Date, so format it
// back to a plain key rather than letting toISOString shift it.
function dateKeyOf(value) {
  if (typeof value === 'string') return value.slice(0, 10);
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function rowToBooking(row) {
  return {
    bookingCode: row.booking_code,
    serviceId: row.service_id,
    requestedBarberId: row.requested_barber_id,
    barberId: row.barber_id,
    dateKey: dateKeyOf(row.date_key),
    time: row.start_slot,
    slotCount: row.slot_count,
    name: row.customer_name,
    phone: row.phone,
    note: row.note,
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    cancelledAt: row.cancelled_at
      ? (row.cancelled_at instanceof Date ? row.cancelled_at.toISOString() : row.cancelled_at)
      : null,
  };
}

/* ---------------- Create ---------------- */

// One transaction: claim the bookings row (subject to the per-phone cap) and all
// of its slot rows, or nothing at all.
async function claim({ bookingCode, barberId, fields, span }) {
  const sql = await getDb();
  return sql.begin(async tx => {
    // Serialise concurrent attempts from the SAME phone number. Without this the
    // per-phone cap below is not actually enforced: under READ COMMITTED the
    // count subquery reads the snapshot from the start of the statement, so two
    // simultaneous requests both see 2 and both insert a fourth booking.
    // Different phone numbers hash to different lock keys and never contend.
    // (The no-double-booking rule needs no lock — the unique index handles it.)
    await tx`select pg_advisory_xact_lock(hashtext(${fields.phone}))`;

    const rows = await tx`
      insert into bookings
        (booking_code, service_id, requested_barber_id, barber_id, date_key,
         start_slot, slot_count, customer_name, phone, note)
      select ${bookingCode}, ${fields.serviceId}, ${fields.requestedBarberId}, ${barberId},
             ${fields.dateKey}, ${fields.time}, ${span.length}, ${fields.name},
             ${fields.phone}, ${fields.note}
      where (
        select count(*) from bookings
        where phone = ${fields.phone}
          and status = 'confirmed'
          and date_key >= ${todayKey()}
      ) < ${MAX_ACTIVE_PER_PHONE}
      returning *
    `;

    // Zero rows means the WHERE guard failed — the cap, not a conflict.
    if (rows.length === 0) throw new CapExceeded();

    const booking = rows[0];
    await tx`
      insert into booking_slots ${tx(
        span.map(label => ({
          booking_id: booking.id,
          barber_id: barberId,
          date_key: fields.dateKey,
          slot_label: label,
        })),
      )}
    `;
    return booking;
  });
}

/**
 * @returns { booking } | { error: 'slot_unavailable' | 'too_many_bookings' }
 *
 * `requestedBarberId` may be 'any', in which case concrete barbers are tried in
 * catalogue order. The barber that ends up on the row is the assigned barber.
 */
export async function createBooking({ serviceId, barberId, dateKey, time, name, phone, note }) {
  const slotCount = slotCountFor(serviceId);
  const span = spanFor(time, slotCount);
  // Runs past closing — the slot exists but cannot start this service.
  if (!span) return { error: 'slot_unavailable' };

  const candidates = barberId === ANY_BARBER_ID
    ? CONCRETE_BARBERS.map(b => b.id)
    : [barberId];

  const fields = {
    serviceId,
    requestedBarberId: barberId,
    dateKey,
    time,
    name,
    phone,
    note: note ?? '',
  };

  for (const candidate of candidates) {
    let codeExhausted = true;
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      try {
        const row = await claim({
          bookingCode: generateBookingCode(),
          barberId: candidate,
          fields,
          span,
        });
        return { booking: rowToBooking(row) };
      } catch (err) {
        // The cap is a property of the phone number, not of the barber, so every
        // remaining candidate would fail identically. Stop here.
        if (err instanceof CapExceeded) return { error: 'too_many_bookings' };
        // Someone else holds this barber for part of the span — try the next one.
        if (isSlotClash(err)) { codeExhausted = false; break; }
        // Astronomically unlikely: same random code twice. Retry, same barber.
        if (isCodeClash(err)) continue;
        throw err;
      }
    }
    if (codeExhausted) {
      throw new Error(`Could not allocate a unique booking code in ${CODE_ATTEMPTS} attempts`);
    }
  }

  return { error: 'slot_unavailable' };
}

/* ---------------- Read ---------------- */

export async function getBookingByCode(code) {
  const sql = await getDb();
  const rows = await sql`select * from bookings where booking_code = ${code}`;
  return rows.length ? rowToBooking(rows[0]) : null;
}

export async function listBookingsForDate(dateKey) {
  const sql = await getDb();
  const rows = await sql`
    select * from bookings
    where date_key = ${dateKey}
    order by start_slot asc, barber_id asc
  `;
  return rows.map(rowToBooking);
}

/* ---------------- Cancel ---------------- */

// Cancelling deletes the slot claims but keeps the booking row, so the freed
// time is immediately bookable by someone else and the history survives.
// @returns { booking } | { error: 'not_found' | 'already_cancelled' | 'too_late' }
export async function cancelBooking(code, { now = new Date() } = {}) {
  const sql = await getDb();
  return sql.begin(async tx => {
    const rows = await tx`select * from bookings where booking_code = ${code} for update`;
    if (rows.length === 0) return { error: 'not_found' };

    const booking = rowToBooking(rows[0]);
    if (booking.status === 'cancelled') return { error: 'already_cancelled' };

    const today = todayKey(now);
    const startedAlready = booking.dateKey < today
      || (booking.dateKey === today && slotToMinutes(booking.time) <= nowMinutes(now));
    if (startedAlready) return { error: 'too_late' };

    const updated = await tx`
      update bookings
      set status = 'cancelled', cancelled_at = now()
      where id = ${rows[0].id}
      returning *
    `;
    await tx`delete from booking_slots where booking_id = ${rows[0].id}`;
    return { booking: rowToBooking(updated[0]) };
  });
}

/* ---------------- Retention (decision #9) ---------------- */

export async function purgeOlderThan(cutoffDateKey) {
  const sql = await getDb();
  const rows = await sql`
    delete from bookings where date_key < ${cutoffDateKey} returning id
  `;
  return rows.length;
}

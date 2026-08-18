/* ---------------- Availability (server-only) ---------------- */
// Availability is derived, never stored. It is a function of the triple
// (date, barber, service): the service's duration decides how many consecutive
// slots must be free, so the same slot can be free for a shave and taken for a
// colour. See docs/adr/0002-availability-derived-from-booking-slots.md.

import { getDb } from './db.js';
import { slotToMinutes } from './clock.js';
import {
  ANY_BARBER_ID,
  CONCRETE_BARBERS,
  SLOT_GRID,
  earliestBookableMinute,
  getBarber,
  getService,
  isValidDateKey,
  slotCountFor,
  spanFor,
} from './catalog.js';

/**
 * Pure core: given the slots already claimed, which start slots are bookable?
 *
 * @param claimedByBarber Map<barberId, Set<slotLabel>> — claims for this date only.
 * @returns [{ label, available }] for every slot in the grid.
 */
export function computeSlots({ dateKey, barberId, serviceId, claimedByBarber, now = new Date() }) {
  const slotCount = slotCountFor(serviceId);
  const candidates = barberId === ANY_BARBER_ID
    ? CONCRETE_BARBERS.map(b => b.id)
    : [barberId];
  const earliest = earliestBookableMinute(dateKey, now);

  return SLOT_GRID.map(label => {
    if (slotToMinutes(label) < earliest) return { label, available: false };

    const span = spanFor(label, slotCount);
    if (!span) return { label, available: false }; // would run past closing

    const available = candidates.some(candidate => {
      const claimed = claimedByBarber.get(candidate);
      if (!claimed) return true;
      return span.every(slot => !claimed.has(slot));
    });
    return { label, available };
  });
}

async function loadClaims(dateKey) {
  const sql = await getDb();
  const rows = await sql`
    select barber_id, slot_label
    from booking_slots
    where date_key = ${dateKey}
  `;
  const claimedByBarber = new Map();
  for (const row of rows) {
    let set = claimedByBarber.get(row.barber_id);
    if (!set) { set = new Set(); claimedByBarber.set(row.barber_id, set); }
    set.add(row.slot_label);
  }
  return claimedByBarber;
}

/**
 * Validates its inputs and returns either { error } or { slots }. Callers map
 * the error code onto a 400 — no throwing for bad input.
 */
export async function getAvailability({ dateKey, barberId, serviceId, now = new Date() }) {
  if (!isValidDateKey(dateKey, now)) return { error: 'invalid_date' };
  if (!getBarber(barberId)) return { error: 'invalid_barber' };
  if (!getService(serviceId)) return { error: 'invalid_service' };

  const claimedByBarber = await loadClaims(dateKey);
  return { slots: computeSlots({ dateKey, barberId, serviceId, claimedByBarber, now }) };
}

/**
 * Which barbers could take a booking of `slotCount` slots starting at
 * `startSlot`, in catalogue order. Used by the confirm path to build its
 * candidate list; the unique constraint, not this list, is what actually
 * prevents a double booking.
 */
export function candidateBarbersFor({ requestedBarberId }) {
  return requestedBarberId === ANY_BARBER_ID
    ? CONCRETE_BARBERS.map(b => b.id)
    : [requestedBarberId];
}

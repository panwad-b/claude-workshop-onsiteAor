/* ---------------- Catalogue + slot grid (server-only) ---------------- */
// Services and barbers are a fixed catalogue, not user data, so they stay in
// code rather than in Postgres — a price change shouldn't need a migration.
// Deliberately NOT shared with lib/data.js (client-only formatting helpers).

import { LEAD_MINUTES, WINDOW_SIZE, addDaysToKey, isDateKeyFormat, minutesToSlot, nowMinutes, todayKey } from './clock.js';

export const SERVICES = [
  { id: 'cut', name: 'ตัดผม', desc: 'ตัดผมสไตล์ตามต้องการ', price: 300, duration: 30, icon: '💇' },
  { id: 'cutwash', name: 'ตัดผม + สระ', desc: 'ตัดผมพร้อมสระให้สดชื่น', price: 450, duration: 45, icon: '🧴' },
  { id: 'shave', name: 'โกนหนวด', desc: 'โกนหนวดเก็บทรง คมกริบ', price: 150, duration: 15, icon: '🪒' },
  { id: 'color', name: 'ทำสีผม', desc: 'ทำสีผมพร้อมทรีตเมนต์', price: 800, duration: 90, icon: '🎨' },
];

export const ANY_BARBER_ID = 'any';

export const BARBERS = [
  { id: ANY_BARBER_ID, name: 'คนไหนก็ได้', desc: 'ให้ทางร้านจัดให้', rating: null, avatar: '🙌' },
  { id: 'b1', name: 'ช่างเอ็ม', desc: 'ชำนาญทรงฟาด, อันเดอร์คัต', rating: 4.9, avatar: '👨‍🦱' },
  { id: 'b2', name: 'ช่างบอส', desc: 'ชำนาญทำสี, ทรีตเมนต์', rating: 4.8, avatar: '🧔' },
  { id: 'b3', name: 'ช่างนัท', desc: 'ชำนาญทรงคลาสสิก, โกนหนวด', rating: 4.7, avatar: '👨' },
];

// 'any' is a request, never an assignee. These are the barbers a booking can
// actually be stored against, in the order the auto-assign tries them.
export const CONCRETE_BARBERS = BARBERS.filter(b => b.id !== ANY_BARBER_ID);

/* ---------------- Shop hours ---------------- */

export const OPEN_MINUTES = 10 * 60;  // 10:00
export const CLOSE_MINUTES = 18 * 60; // 18:00 — last slot may START here
export const SLOT_MINUTES = 30;

function buildSlotGrid() {
  const grid = [];
  for (let m = OPEN_MINUTES; m <= CLOSE_MINUTES; m += SLOT_MINUTES) {
    grid.push(minutesToSlot(m));
  }
  return grid;
}

// 10:00, 10:30, ... 17:30, 18:00 — same every day.
export const SLOT_GRID = buildSlotGrid();

/* ---------------- Lookups ---------------- */

export function getService(serviceId) { return SERVICES.find(s => s.id === serviceId); }
export function getBarber(barberId) { return BARBERS.find(b => b.id === barberId); }

// How many consecutive slots a service occupies. A 45-minute service takes two
// 30-minute slots; a 90-minute one takes three.
export function slotCountFor(serviceId) {
  const service = getService(serviceId);
  if (!service) return null;
  return Math.ceil(service.duration / SLOT_MINUTES);
}

// The consecutive slot labels a booking starting at `startSlot` would occupy, or
// null if the span would run past closing time.
export function spanFor(startSlot, slotCount) {
  const startIndex = SLOT_GRID.indexOf(startSlot);
  if (startIndex < 0) return null;
  if (startIndex + slotCount > SLOT_GRID.length) return null;
  return SLOT_GRID.slice(startIndex, startIndex + slotCount);
}

/* ---------------- Booking window ---------------- */

export function buildDateKeys(now = new Date()) {
  const first = todayKey(now);
  return Array.from({ length: WINDOW_SIZE }, (_, i) => addDaysToKey(first, i));
}

export function isValidDateKey(dateKey, now = new Date()) {
  return isDateKeyFormat(dateKey) && buildDateKeys(now).includes(dateKey);
}

// The earliest minute-of-day that may be booked on `dateKey`. Only today is
// constrained by lead time; future dates are open from opening time.
export function earliestBookableMinute(dateKey, now = new Date()) {
  if (dateKey !== todayKey(now)) return OPEN_MINUTES;
  return nowMinutes(now) + LEAD_MINUTES;
}

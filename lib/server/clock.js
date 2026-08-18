/* ---------------- Shop-local clock (server-only, pure) ---------------- */
// Every notion of "now" in this app comes from here. Vercel functions run in
// UTC, so reading local parts off `new Date()` shifts the calendar day for any
// request between 00:00 and 07:00 ICT. `toISOString()` has the same problem.
// Nothing in this file touches the database — see lib/server/*.test.js.

export const TZ = 'Asia/Bangkok';

// Minimum notice before an appointment may start.
export const LEAD_MINUTES = 30;

// Days offered for booking, counting today as day 0.
export const WINDOW_SIZE = 14;

const KEY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

// 'en-CA' formats as YYYY-MM-DD, which is exactly the date key format.
export function todayKey(now = new Date()) {
  return KEY_FORMAT.format(now);
}

// Minutes since midnight, shop-local.
export function nowMinutes(now = new Date()) {
  const [h, m] = TIME_FORMAT.format(now).split(':');
  return Number(h) * 60 + Number(m);
}

export function slotToMinutes(label) {
  const [h, m] = label.split(':');
  return Number(h) * 60 + Number(m);
}

export function minutesToSlot(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Date-key arithmetic done on the key itself. Noon UTC is used as the anchor so
// that adding whole days can never cross a day boundary in either direction,
// whatever the offset of the target zone.
export function addDaysToKey(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d, 12));
  anchor.setUTCDate(anchor.getUTCDate() + days);
  return KEY_FORMAT.format(anchor);
}

export function isDateKeyFormat(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

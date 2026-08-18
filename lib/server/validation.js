/* ---------------- Request validation (server-only) ---------------- */
// The client validates too, for immediate feedback, but this is the boundary
// that actually decides. Error codes are machine-readable ASCII; the Thai
// wording lives in the components.

import { SLOT_GRID, getBarber, getService, isValidDateKey } from './catalog.js';

export const PHONE_PATTERN = /^0\d{9}$/;
const MAX_NAME = 80;
const MAX_NOTE = 300;

export function validateBookingRequest(body, now = new Date()) {
  const serviceId = body?.serviceId;
  const barberId = body?.barberId;
  const dateKey = body?.dateKey;
  const time = body?.time;
  const name = String(body?.name ?? '').trim();
  const phone = String(body?.phone ?? '').trim();
  const note = String(body?.note ?? '').trim();

  const errors = {};

  if (!getService(serviceId)) errors.service = 'invalid';
  if (!getBarber(barberId)) errors.barber = 'invalid';

  if (!name) errors.name = 'required';
  else if (name.length > MAX_NAME) errors.name = 'too_long';

  if (!PHONE_PATTERN.test(phone)) errors.phone = 'invalid_format';

  if (note.length > MAX_NOTE) errors.note = 'too_long';

  // A slot is only meaningful once the date is known to be inside the window.
  if (!isValidDateKey(dateKey, now)) errors.slot = 'invalid';
  else if (!SLOT_GRID.includes(time)) errors.slot = 'invalid';

  if (Object.keys(errors).length > 0) return { errors };
  return { fields: { serviceId, barberId, dateKey, time, name, phone, note } };
}

export function isPhoneSuffix(value) {
  return /^\d{4}$/.test(String(value ?? ''));
}

// Whether `phone4` proves ownership of this booking. Callers must answer 404 on
// failure, never 403 — a booking code is short enough to guess, so a
// distinguishable response would confirm which codes exist.
export function matchesPhoneSuffix(booking, phone4) {
  return isPhoneSuffix(phone4) && booking.phone.slice(-4) === String(phone4);
}

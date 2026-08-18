async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status}`);
  return res.json();
}

// Never throws on 4xx/409 — returns a discriminated result so callers render
// inline UI instead of catching an exception.
async function sendJson(url, body) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    return { ok: false, status: 0, data: null }; // network failure
  }
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

export function fetchServices() { return getJson('/api/services'); }
export function fetchBarbers() { return getJson('/api/barbers'); }
export function fetchDates() { return getJson('/api/dates'); } // { today, dateKeys }

// barberId and serviceId are required by the API: how many consecutive slots must
// be free depends on the service, and which barber's day is being checked
// determines whether they are.
export function fetchAvailability(dateKey, { barberId, serviceId }) {
  const query = new URLSearchParams({ barberId, serviceId });
  return getJson(`/api/availability/${dateKey}?${query}`); // { dateKey, slots }
}

export function createBooking(payload) {
  return sendJson('/api/bookings', payload);
}

// Reading or cancelling a booking needs the last four digits of the phone number
// as well as the code; a wrong suffix is answered 404, the same as a wrong code.
export async function lookupBooking(code, phone4) {
  const query = new URLSearchParams({ phone4 });
  let res;
  try {
    res = await fetch(`/api/bookings/${encodeURIComponent(code)}?${query}`);
  } catch {
    return { ok: false, status: 0, data: null };
  }
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

export function cancelBooking(code, phone4) {
  return sendJson(`/api/bookings/${encodeURIComponent(code)}/cancel`, { phone4 });
}

/* ---------------- Shop Console ---------------- */

export function adminLogin(password) { return sendJson('/api/admin/login', { password }); }
export function adminLogout() { return sendJson('/api/admin/logout'); }

export async function fetchAdminBookings(dateKey) {
  const query = new URLSearchParams({ dateKey });
  let res;
  try {
    res = await fetch(`/api/admin/bookings?${query}`);
  } catch {
    return { ok: false, status: 0, data: null };
  }
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

export function adminCancelBooking(code) {
  return sendJson(`/api/admin/bookings/${encodeURIComponent(code)}/cancel`);
}

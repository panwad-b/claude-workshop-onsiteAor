/* ---------------- Shop Console auth (server-only) ---------------- */
// One shared shop password (decision #4). The session cookie carries an expiry
// and an HMAC over it — nothing else. There is no session table, and by design
// the Console cannot attribute an action to an individual staff member.

import { createHmac, timingSafeEqual } from 'node:crypto';

import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'shop_session';
const SESSION_HOURS = 12;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set — the Shop Console cannot be used without it`);
  return value;
}

// Constant-time compare that also tolerates length differences (timingSafeEqual
// throws on mismatched lengths, which would itself leak the length).
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  const hashA = createHmac('sha256', 'compare').update(bufA).digest();
  const hashB = createHmac('sha256', 'compare').update(bufB).digest();
  return timingSafeEqual(hashA, hashB);
}

export function verifyPassword(candidate) {
  return safeEqual(candidate ?? '', requiredEnv('ADMIN_PASSWORD'));
}

function sign(payload) {
  return createHmac('sha256', requiredEnv('ADMIN_SESSION_SECRET')).update(payload).digest('hex');
}

export function issueSession(now = new Date()) {
  const expiresAt = now.getTime() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = String(expiresAt);
  return {
    value: `${payload}.${sign(payload)}`,
    options: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_HOURS * 60 * 60,
    },
  };
}

export function isValidSession(cookieValue, now = new Date()) {
  if (!cookieValue) return false;
  const [payload, signature] = String(cookieValue).split('.');
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  const expiresAt = Number(payload);
  return Number.isFinite(expiresAt) && expiresAt > now.getTime();
}

// Reads the session cookie of the current request. Auth is enforced inside the
// admin route handlers rather than in a proxy file — only a few routes need it,
// and Next 16 renamed middleware.js to proxy.js, so keeping the check next to
// what it protects avoids depending on that convention at all.
export async function requireSession() {
  const cookieStore = await cookies();
  return isValidSession(cookieStore.get(SESSION_COOKIE)?.value);
}

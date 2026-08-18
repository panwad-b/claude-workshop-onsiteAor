import { cookies } from 'next/headers';

import { SESSION_COOKIE, issueSession, verifyPassword } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }

  if (!verifyPassword(body?.password)) {
    return Response.json({ error: 'invalid_password' }, { status: 401 });
  }

  const session = issueSession();
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, session.value, session.options);

  return new Response(null, { status: 204 });
}

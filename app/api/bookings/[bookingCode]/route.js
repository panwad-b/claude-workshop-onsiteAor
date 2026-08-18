import { getBookingByCode } from '@/lib/server/bookingsDb';
import { matchesPhoneSuffix } from '@/lib/server/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// A booking code is short enough to guess and the record holds a name and a
// phone number, so the last four digits of the phone are required to read it.
// A mismatch answers 404, not 403 — otherwise this endpoint tells an attacker
// which codes exist.
export async function GET(request, { params }) {
  const { bookingCode } = await params;
  const phone4 = new URL(request.url).searchParams.get('phone4');

  const booking = await getBookingByCode(bookingCode);
  if (!booking || !matchesPhoneSuffix(booking, phone4)) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  return Response.json(booking);
}

import { cancelBooking, getBookingByCode } from '@/lib/server/bookingsDb';
import { matchesPhoneSuffix } from '@/lib/server/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request, { params }) {
  const { bookingCode } = await params;
  let body;
  try { body = await request.json(); } catch { body = {}; }

  // Authenticate first, decide second. Returning already_cancelled or too_late
  // before the phone check would confirm to a caller holding a guessed code that
  // the booking is real.
  const existing = await getBookingByCode(bookingCode);
  if (!existing || !matchesPhoneSuffix(existing, body?.phone4)) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  const result = await cancelBooking(bookingCode);
  if (result.error === 'not_found') {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }
  if (result.error) {
    return Response.json({ error: result.error }, { status: 409 });
  }

  console.log(`booking cancelled by customer: ${result.booking.bookingCode}`);
  return Response.json(result.booking);
}

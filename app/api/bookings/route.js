import { createBooking } from '@/lib/server/bookingsDb';
import { validateBookingRequest } from '@/lib/server/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }

  const validated = validateBookingRequest(body);
  if (validated.errors) return Response.json({ errors: validated.errors }, { status: 400 });

  const result = await createBooking(validated.fields);

  if (result.error === 'too_many_bookings') {
    return Response.json({ error: 'too_many_bookings' }, { status: 429 });
  }
  if (result.error) {
    return Response.json({ error: 'slot_unavailable' }, { status: 409 });
  }

  // Log the code only — never the name, phone, or note (decision #9: Vercel
  // function logs are retained and searchable).
  console.log(`booking created: ${result.booking.bookingCode} ${result.booking.dateKey} ${result.booking.time} barber=${result.booking.barberId}`);

  return Response.json(result.booking, { status: 201 });
}

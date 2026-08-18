import { requireSession } from '@/lib/server/adminAuth';
import { cancelBooking } from '@/lib/server/bookingsDb';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// The shop cancels on a customer's behalf, so no phone suffix is required here —
// the session is the authorisation.
export async function POST(request, { params }) {
  if (!(await requireSession())) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { bookingCode } = await params;
  const result = await cancelBooking(bookingCode);

  if (result.error === 'not_found') {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }
  if (result.error) {
    return Response.json({ error: result.error }, { status: 409 });
  }

  console.log(`booking cancelled by shop: ${result.booking.bookingCode}`);
  return Response.json(result.booking);
}

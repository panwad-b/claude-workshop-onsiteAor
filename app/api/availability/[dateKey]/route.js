import { getAvailability } from '@/lib/server/availability';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// barberId and serviceId are required: availability is a function of all three
// (see docs/adr/0002-availability-derived-from-booking-slots.md), because the
// service's duration decides how many following slots must also be free.
export async function GET(request, { params }) {
  const { dateKey } = await params;
  const { searchParams } = new URL(request.url);
  const barberId = searchParams.get('barberId');
  const serviceId = searchParams.get('serviceId');

  if (!barberId) return Response.json({ error: 'invalid_barber' }, { status: 400 });
  if (!serviceId) return Response.json({ error: 'invalid_service' }, { status: 400 });

  const result = await getAvailability({ dateKey, barberId, serviceId });
  if (result.error) return Response.json({ error: result.error }, { status: 400 });

  return Response.json({ dateKey, barberId, serviceId, slots: result.slots });
}

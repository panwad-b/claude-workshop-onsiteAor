import { requireSession } from '@/lib/server/adminAuth';
import { listBookingsForDate } from '@/lib/server/bookingsDb';
import { isValidDateKey } from '@/lib/server/catalog';
import { todayKey } from '@/lib/server/clock';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  if (!(await requireSession())) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const dateKey = new URL(request.url).searchParams.get('dateKey') || todayKey();
  if (!isValidDateKey(dateKey)) {
    return Response.json({ error: 'invalid_date' }, { status: 400 });
  }

  return Response.json({ dateKey, bookings: await listBookingsForDate(dateKey) });
}

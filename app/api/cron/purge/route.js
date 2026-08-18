import { purgeOlderThan } from '@/lib/server/bookingsDb';
import { addDaysToKey, todayKey } from '@/lib/server/clock';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Retention (decision #9): names and phone numbers are personal data under PDPA,
// so bookings are deleted 90 days after their appointment date. Scheduled daily
// in vercel.json; the cascade on booking_slots removes any leftover claims.
const RETENTION_DAYS = 90;

export async function POST(request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const cutoff = addDaysToKey(todayKey(), -RETENTION_DAYS);
  const deleted = await purgeOlderThan(cutoff);

  console.log(`retention purge: deleted ${deleted} bookings before ${cutoff}`);
  return Response.json({ deleted, cutoff });
}

// Vercel's cron scheduler issues GET requests; accept both so the schedule and a
// manual curl behave the same.
export const GET = POST;

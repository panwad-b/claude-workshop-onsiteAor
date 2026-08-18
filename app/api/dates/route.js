import { buildDateKeys } from '@/lib/server/catalog';
import { todayKey } from '@/lib/server/clock';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return Response.json({ today: todayKey(), dateKeys: buildDateKeys() });
}

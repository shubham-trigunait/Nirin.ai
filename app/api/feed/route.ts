import { type NextRequest, NextResponse } from 'next/server';
import { cleanFilters, getFeed } from '@/lib/feed';
import { profile, who } from '@/lib/visitor';
import { busy } from '@/lib/limit';

/** The app sends the IDs it already holds, so nothing repeats even when answers or votes change the order. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'feed', 900); if (no) return no;
  const b = await req.json().catch(() => ({}));
  const visitor = (await who(req.cookies)).id;
  const exclude = (Array.isArray(b.have) ? b.have : []).filter((n: unknown) => Number.isInteger(n)).slice(-1000);
  const since = new Date(b.since);
  const items = await getFeed({ visitor, profile: await profile(visitor), filters: cleanFilters(b.filters ?? {}), exclude, since: isNaN(+since) ? undefined : since.toISOString() });
  return NextResponse.json(items, { headers: { 'cache-control': 'private, no-store' } });
}

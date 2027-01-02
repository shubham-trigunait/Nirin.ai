import { type NextRequest, NextResponse } from 'next/server';
import { cleanFilters, getFeed } from '@/lib/feed';
import { member, profile, topicIds, who } from '@/lib/visitor';
import { busy } from '@/lib/limit';
import { later } from '@/lib/later';
import { topUp } from '@/lib/run';

export const maxDuration = 300;

/** The app sends the IDs it already holds, so nothing repeats even when answers or votes change the order. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'feed', 900) ?? await member(req); if (no) return no;
  const b = await req.json().catch(() => ({}));
  const visitor = (await who(req.cookies)).id;
  const exclude = (Array.isArray(b.have) ? b.have : []).filter((n: unknown) => Number.isInteger(n)).slice(-1000);
  const since = new Date(b.since);
  later('top up', topUp);
  const p = await profile(visitor);
  if (Number.isInteger(b.topic) && (await topicIds(visitor)).includes(b.topic)) p.topics = [b.topic]; // just this one, for a topic that has only now been filled
  const filters = cleanFilters(b.filters ?? {});
  if (filters.shared) p.topics = []; // what people share, whatever it is about
  else if (Number.isInteger(b.filters?.topic) && (await topicIds(visitor)).includes(b.filters.topic)) { filters.topic = b.filters.topic; p.topics = [b.filters.topic]; }
  const items = await getFeed({ visitor, profile: p, filters, exclude, since: isNaN(+since) ? undefined : since.toISOString() });
  return NextResponse.json(items, { headers: { 'cache-control': 'private, no-store' } });
}

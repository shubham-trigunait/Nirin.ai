import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { later } from '@/lib/later';
import { busy, told } from '@/lib/limit';
import { LIVE, post, unpost } from '@/lib/post';
import { summarise } from '@/lib/summary';
import { member, who } from '@/lib/visitor';

export const maxDuration = 120;
const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31;
const no = (error: string) => NextResponse.json({ error }, { status: 400 });

/** What the sheet needs: the topics to choose from, and how the item is shared now. */
export async function GET(req: NextRequest) {
  const shut = await busy(req, 'post', 300) ?? await member(req); if (shut) return shut;
  const id = Number(req.nextUrl.searchParams.get('id')); if (!whole(id)) return no('Invalid request');
  const { id: visitor, user } = await who(req.cookies);
  const [topics, [mine], [item]] = await Promise.all([
    q<{ id: number; name: string; color: string }>('select id, name, color from topics where owner is null order by lower(name)'),
    q<{ topic_id: number | null; state: string }>('select topic_id, state from shares where item_id=$1 and visitor=$2', [id, visitor]),
    q<{ topic_id: number | null }>(`select topic_id from items where id=$1 and status='published'`, [id])]);
  const shared = !!mine && LIVE.includes(`'${mine.state}'`);
  return NextResponse.json({ topics, as: user?.username ?? '', shared, to: !shared ? null : mine.topic_id ? 'topic' : 'all', held: mine?.state === 'held' || mine?.state === 'removed', topic: mine?.topic_id ?? item?.topic_id ?? null });
}
export async function POST(req: NextRequest) {
  const shut = await busy(req, 'post', 300) ?? await member(req); if (shut) return shut;
  const b = await req.json().catch(() => null); if (!whole(b?.id) || !(b.to === 'all' || whole(b.topic))) return no('Choose a topic');
  try { await post((await who(req.cookies)).id, b.id, b.to === 'all' ? null : b.topic); } catch (e) { return no(told(e)); }
  later('summary', () => summarise(new Map(), [b.id]));
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest) {
  const shut = await busy(req, 'post', 300) ?? await member(req); if (shut) return shut;
  const b = await req.json().catch(() => null); if (!whole(b?.id)) return no('Invalid request');
  await unpost((await who(req.cookies)).id, b.id);
  return NextResponse.json({ ok: true });
}

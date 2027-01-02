import { after, type NextRequest, NextResponse } from 'next/server';
import { unlinkAll } from '@/lib/connect';
import { q } from '@/lib/db';
import { change, COOKIE, identify, member, profile, save, SESSION, topicIds } from '@/lib/visitor';
import { emptyOnes, fill } from '@/lib/run';
import { busy } from '@/lib/limit';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const no = await busy(req, 'me', 300) ?? await member(req); if (no) return no;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { id, remember } = await identify(req);
  const p = await profile(id);
  const problem = change(p, b, await topicIds(id));
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  await save(id, p);
  if (Array.isArray(b.topics)) { const empty = await emptyOnes(p.topics); if (empty.length) after(() => fill(empty)); }
  return remember(NextResponse.json({ ok: true }));
}

/** Forget everything: answers, topics, goals, follows, saves, votes and history. */
export async function DELETE(req: NextRequest) {
  const no = await busy(req, 'me', 300); if (no) return no;
  const { id } = await identify(req);
  await unlinkAll(id);
  await q('delete from items where owner=$1', [id]);
  await q('delete from topics where owner=$1', [id]); // their sources and finds go with them
  for (const t of ['profiles', 'follows', 'reactions', 'views', 'picks', 'share_keys', 'learned', 'days']) await q(`delete from ${t} where visitor=$1`, [id]);
  await q('delete from users where id=$1', [id]); // sessions and sign-in methods go with it
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE); res.cookies.delete(SESSION);
  return res;
}

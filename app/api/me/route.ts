import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { tuned } from '@/lib/persona';
import { change, COOKIE, identify, profile, save } from '@/lib/visitor';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { id, remember } = identify(req);
  const p = await profile(id);
  const problem = change(p, b, (await q<{ id: number }>('select id from topics order by id')).map((t) => t.id));
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  await save(id, p);
  return remember(NextResponse.json({ status: tuned(p.answers, Object.keys(p.goals)) }));
}

/** Forget everything: answers, topics, goals, follows, saves, votes and history. */
export async function DELETE(req: NextRequest) {
  const { id } = identify(req);
  for (const t of ['profiles', 'follows', 'reactions', 'views']) await q(`delete from ${t} where visitor=$1`, [id]);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}

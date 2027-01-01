import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b || !Number.isInteger(b.id) || b.id < 1 || b.id > 2147483647 || ![-1, 0, 1].includes(b.vote) || typeof b.saved !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const had = req.cookies.get('sift_visitor')?.value;
  const visitor = had && /^[\da-f-]{36}$/.test(had) ? had : randomUUID();
  const rows = await q(
    `insert into reactions (item_id, visitor, vote, saved) select id, $2, $3::int, $4::boolean from items where id=$1::int and status='published'
     on conflict (item_id, visitor) do update set vote=excluded.vote, saved=excluded.saved, updated_at=now() returning item_id`,
    [b.id, visitor, b.vote, b.saved]);
  if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const res = NextResponse.json({ ok: true });
  // The random ID is set only once someone saves or votes, and holds nothing about them.
  if (visitor !== had) res.cookies.set('sift_visitor', visitor, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, maxAge: 365 * 86400, path: '/' });
  return res;
}

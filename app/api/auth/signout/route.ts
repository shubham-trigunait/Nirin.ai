import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { COOKIE, hash, SESSION, who } from '@/lib/visitor';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null), { user } = await who(req.cookies), token = req.cookies.get(SESSION)?.value;
  if (b?.everywhere && user) await q('delete from sessions where user_id=$1', [user.id]);
  else if (token) await q('delete from sessions where token=$1', [hash(token)]);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION); res.cookies.delete(COOKIE);
  return res;
}

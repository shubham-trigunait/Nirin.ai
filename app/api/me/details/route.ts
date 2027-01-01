import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { check } from '@/lib/details';
import { who } from '@/lib/visitor';
import { busy } from '@/lib/limit';

/** Saves name, gender and date of birth. Nothing is stored for someone who is too young. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'me', 300); if (no) return no;
  const { user } = await who(req.cookies);
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const r = check(await req.json().catch(() => null));
  if ('error' in r) {
    if (r.young) await q(`update users set born=null, gender='', city='', country='' where id=$1 and joined_at is null`, [user.id]);
    return NextResponse.json(r, { status: 400 });
  }
  await q('update users set name=$2, gender=$3, born=$4::text::date, joined_at=coalesce(joined_at, now()) where id=$1', [user.id, r.ok.name, r.ok.gender, r.ok.born]);
  return NextResponse.json({ ok: true });
}

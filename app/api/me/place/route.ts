import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { cityAt } from '@/lib/place';
import { who } from '@/lib/visitor';
import { busy } from '@/lib/limit';

/** Turns the browser's position into a city and keeps only that. The position itself is never stored or logged. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'me', 300); if (no) return no;
  const { user } = await who(req.cookies);
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const b = await req.json().catch(() => null), at = cityAt(b?.lat, b?.lon);
  if (!at) return NextResponse.json({ error: 'I could not match your location to a city' }, { status: 400 });
  await q('update users set city=$2, country=$3 where id=$1', [user.id, at.city, at.country]);
  return NextResponse.json(at);
}
export async function DELETE(req: NextRequest) {
  const no = await busy(req, 'me', 300); if (no) return no;
  const { user } = await who(req.cookies);
  if (user) await q(`update users set city='', country='' where id=$1`, [user.id]);
  return NextResponse.json({ ok: true });
}

import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { busy } from '@/lib/limit';
import { cleanJpeg } from '@/lib/people';
import { who } from '@/lib/visitor';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
/** Replaces this person's picture. Each one gets a new random address, so an old one stops working at once. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'photo', 30); if (no) return no;
  const { user } = await who(req.cookies); if (!user) return fail('Sign in first', 401);
  if (Number(req.headers.get('content-length') ?? 0) > 300_000) return fail('That picture is too large', 413);
  const b = await req.json().catch(() => null), data = typeof b?.data === 'string' && b.data.length < 250_000 ? cleanJpeg(Buffer.from(b.data, 'base64')) : null;
  if (!data) return fail('That picture could not be used. Try another one');
  const id = randomUUID();
  await q('insert into photos (id, user_id, data) values ($1,$2,$3) on conflict (user_id) do update set id=excluded.id, data=excluded.data', [id, user.id, data.toString('base64')]);
  await q('update users set photo=$2 where id=$1', [user.id, id]);
  return NextResponse.json({ photo: id });
}
export async function DELETE(req: NextRequest) {
  const no = await busy(req, 'photo', 30); if (no) return no;
  const { user } = await who(req.cookies); if (!user) return fail('Sign in first', 401);
  await q('delete from photos where user_id=$1', [user.id]); await q(`update users set photo='' where id=$1`, [user.id]);
  return NextResponse.json({ ok: true });
}

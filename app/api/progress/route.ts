import { type NextRequest, NextResponse } from 'next/server';
import { busy } from '@/lib/limit';
import { DAILY } from '@/lib/daily';
import { aim, cleanDay, learn, progress, rest, spend } from '@/lib/progress';
import { member, who } from '@/lib/visitor';

const reply = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'private, no-store' } });

/** A person's own progress. There is no way to ask for anyone else's. */
export async function GET(req: NextRequest) {
  const no = await busy(req, 'progress', 1500) ?? await member(req); if (no) return no;
  const day = cleanDay(req.nextUrl.searchParams.get('day')); if (!day) return reply({ error: 'Check the date on your phone' }, 400);
  return reply(await progress((await who(req.cookies)).id, day));
}

/** Takes any of: a finished post, seconds spent, that the place to stop was shown, or a new daily goal. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'progress', 1500) ?? await member(req); if (no) return no;
  const b = await req.json().catch(() => null), day = cleanDay(b?.day), { id } = await who(req.cookies);
  if (!day) return reply({ error: 'Check the date on your phone' }, 400);
  if (!id) return reply({ error: 'Choose your topics first' }, 400);
  if (b.goal !== undefined) { if (!DAILY.includes(b.goal)) return reply({ error: 'Invalid request' }, 400); await aim(id, b.goal); }
  if (Number.isInteger(b.item) && b.item > 0 && b.item < 2 ** 31) await learn(id, day, b.item);
  if (Number.isFinite(b.seconds) && b.seconds > 0) await spend(id, day, b.seconds);
  if (b.rested === true) await rest(id, day);
  return reply(await progress(id, day));
}

import { after, type NextRequest, NextResponse } from 'next/server';
import { connections, isStuck, sync, unlink } from '@/lib/connect';
import { q } from '@/lib/db';
import { identify } from '@/lib/visitor';
import { busy } from '@/lib/limit';

export const maxDuration = 300;
const find = async (req: NextRequest) => {
  const b = await req.json().catch(() => null), { id } = await identify(req);
  return { visitor: id, c: (await connections(id)).find((x) => x.id === b?.id) };
};

/** Update one connected account now. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'connect', 60); if (no) return no;
  const { c } = await find(req), fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!c) return fail('That account is not connected', 404);
  if (c.state === 'lapsed') return fail('Reconnect this account first');
  if (c.state === 'updating' && !isStuck(c)) return fail('An update is already running', 429);
  const wait = c.synced_at ? 30 - Math.floor((Date.now() - +new Date(c.synced_at)) / 60_000) : 0;
  if (c.state === 'working' && wait > 0) return fail(`Updated just now. Try again in ${wait} min`, 429);
  await q(`update connections set state='updating', note=$2 where id=$1`, [c.id, new Date().toISOString()]);
  after(() => sync(c.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const no = await busy(req, 'connect', 60); if (no) return no;
  const { visitor, c } = await find(req);
  if (c) await unlink(visitor, c.id);
  return NextResponse.json({ ok: true });
}

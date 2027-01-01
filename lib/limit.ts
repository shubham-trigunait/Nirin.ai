import { isIP } from 'node:net';
import { type NextRequest, NextResponse } from 'next/server';
import { q } from './db';
import { hash } from './visitor';

/** Counts an attempt and says whether it is allowed. Counted before it is checked, so many at once cannot slip through together. Keys are hashed, and rows are removed after a day. */
export async function allow(what: string, most: number, minutes: number): Promise<boolean> {
  const key = hash(what);
  if (Math.random() < 0.05) await q(`delete from attempts where at < now() - interval '1 day'`);
  const [{ row }] = await q<{ row: string }>('insert into attempts (what) values ($1) returning ctid::text as row', [key]);
  const [{ n }] = await q<{ n: number }>('select count(*)::int as n from attempts where what=$1 and at > now() - make_interval(mins => $2::int)', [key, minutes]);
  if (n <= most) return true;
  await q('delete from attempts where ctid=$1::text::tid and what=$2', [row, key]);
  return false;
}

/** The connection a request came from, as Vercel reports it. One home gets a whole IPv6 block, so those count as one. */
export function from(h: { get(name: string): string | null }): string {
  const ip = h.get('x-real-ip') ?? 'unknown';
  if (isIP(ip) !== 6 || /^::ffff:\d+\./i.test(ip)) return ip;
  const [head, tail = ''] = ip.split('::'), a = head.split(':').filter(Boolean), b = tail.split(':').filter(Boolean);
  return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

/** Stops one connection from flooding the app. Generous, because many phones in India share one address. Returns the refusal, or null to carry on. */
export async function busy(req: NextRequest, what: string, most: number, minutes = 10): Promise<NextResponse | null> {
  return (await allow(`${what} ${from(req.headers)}`, most, minutes)) ? null : NextResponse.json({ error: 'Too many requests. Try again in a few minutes' }, { status: 429 });
}

/** A message that is safe to show. Errors from the database or the network can hold inner details, so those are replaced. */
export function told(e: unknown, otherwise = 'That did not work. Try again in a moment'): string {
  const x = e as { code?: unknown; name?: string; message?: string };
  return x?.code !== undefined || x?.name !== 'Error' ? otherwise : String(x.message).slice(0, 200);
}

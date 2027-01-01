import type { NextRequest } from 'next/server';
import { allow } from '@/lib/account';
import { byShareKey, keep } from '@/lib/keep';

/** Where the iPhone Shortcut sends links. Replies in plain words, because the Shortcut shows the reply as a notification. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const say = (m: string, status = 200) => new Response(m, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (!(await allow(`share-ip ${req.headers.get('x-real-ip') ?? 'unknown'}`, 60, 10))) return say('Too many at once. Try again in a few minutes.', 429);
  const visitor = await byShareKey((await params).key);
  if (!visitor) return say('This Shortcut is out of date. Open Nirin, then Connectors, then Share to Nirin.', 404);
  const raw = (await req.text()).slice(0, 5000);
  let text = raw;
  try { const b = JSON.parse(raw); text = [b.url, b.text].flat().filter((x) => typeof x === 'string').join(' '); } catch { /* plain text is fine too */ }
  try { const s = await keep(visitor, text); return say(`Saved: ${s.title}`); } catch (e) { return say(e instanceof TypeError ? 'That link could not be read.' : `${(e as Error).message}.`, 200); }
}
export const GET = () => new Response('This address is for the Nirin Shortcut on iPhone.', { headers: { 'content-type': 'text/plain' } });

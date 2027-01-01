import { type NextRequest, NextResponse } from 'next/server';
import { keep, shareKey } from '@/lib/keep';
import { identify } from '@/lib/visitor';

/** Saves something shared from another app on this phone. With { reset: true } it replaces the iPhone address instead. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null), { id, remember } = await identify(req);
  if (b?.reset) return remember(NextResponse.json({ key: await shareKey(id, true) }));
  try { return remember(NextResponse.json(await keep(id, ...['url', 'text', 'title'].map((k) => String(b?.[k] ?? '').slice(0, 2000))))); }
  catch (e) { return NextResponse.json({ error: e instanceof TypeError ? 'That link could not be read' : (e as Error).message.slice(0, 200) }, { status: 400 }); }
}

import { after, type NextRequest, NextResponse } from 'next/server';
import { link, sync } from '@/lib/connect';
import { callbackUrl, identify } from '@/lib/visitor';

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const { id, remember } = identify(req);
  const back = (note: string) => { const r = remember(NextResponse.redirect(new URL(`/connectors${note}`, req.url))); r.cookies.delete({ name: 'yt_state', path: '/api/connect/youtube' }); return r; };
  const p = req.nextUrl.searchParams, state = req.cookies.get('yt_state')?.value, code = p.get('code');
  if (!state || p.get('state') !== state || !code) return back('?note=cancelled');
  try { await link(id, code, callbackUrl(req)); } catch (e) { console.error('youtube link', (e as Error).message); return back('?note=failed'); }
  after(() => sync(id)); // the person goes straight back to the app while this runs
  return back('');
}

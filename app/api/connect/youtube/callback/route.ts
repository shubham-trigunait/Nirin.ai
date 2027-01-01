import { after, type NextRequest, NextResponse } from 'next/server';
import { googleSignIn, signIn } from '@/lib/account';
import { link, sync } from '@/lib/connect';
import { callbackUrl, COOKIE, cookieOptions, identify, SESSION } from '@/lib/visitor';

export const maxDuration = 300;

/** Google sends people back here both after connecting YouTube and after signing in. The state cookie says which it was. */
export async function GET(req: NextRequest) {
  const { id, user, remember } = await identify(req);
  const back = (note: string) => { const r = remember(NextResponse.redirect(new URL(`/connectors${note}`, req.url))); r.cookies.delete({ name: 'yt_state', path: '/api/connect/youtube' }); return r; };
  const p = req.nextUrl.searchParams, state = req.cookies.get('yt_state')?.value, code = p.get('code');
  if (state?.startsWith('login.')) {
    const to = (path: string) => { const r = NextResponse.redirect(new URL(path, req.url)); r.cookies.delete({ name: 'yt_state', path: '/api/connect/youtube' }); return r; };
    if (p.get('state') !== state || !code) return to('/signin?note=cancelled');
    try {
      const token = await signIn(await googleSignIn(code, callbackUrl(req), state), { id, user });
      const r = to(user ? '/settings#account' : '/');
      if (token) { r.cookies.set(SESSION, token, cookieOptions(90)); r.cookies.delete(COOKIE); }
      return r;
    } catch (e) { console.error('google sign-in', (e as Error).message); return to(`/signin?note=${(e as Error).message === 'taken' ? 'taken' : 'failed'}`); }
  }
  if (!state || p.get('state') !== state || !code) return back('?note=cancelled');
  try { await link(id, code, callbackUrl(req)); } catch (e) { console.error('youtube link', (e as Error).message); return back('?note=failed'); }
  after(() => sync(id)); // the person goes straight back to the app while this runs
  return back('');
}

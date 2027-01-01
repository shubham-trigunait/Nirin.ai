import { after, type NextRequest, NextResponse } from 'next/server';
import { googleSignIn, signIn } from '@/lib/account';
import { link, sync } from '@/lib/connect';
import { callbackUrl, COOKIE, cookieOptions, identify, SESSION } from '@/lib/visitor';

export const maxDuration = 300;

/** Google sends people back here after connecting YouTube or Gmail and after signing in. The address says youtube because it is the one registered with Google. The state cookie says which it was. */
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
  const kind = state?.startsWith('mail.') ? 'email' : 'youtube';
  if (!state || p.get('state') !== state || !code) return back('?note=cancelled');
  if (kind === 'email' && !user) return back('?note=cancelled'); // signed out on the way
  let account: string;
  try { account = await link(id, kind, code, callbackUrl(req)); } catch (e) { const m = (e as Error).message; console.error(kind, 'link', m); return back(`?note=${m === 'most' ? 'most' : `failed-${kind}`}`); }
  after(() => sync(account)); // the person goes straight back to the app while this runs
  return back('');
}

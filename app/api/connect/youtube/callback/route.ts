import { after, type NextRequest, NextResponse } from 'next/server';
import { googleSignIn, signIn } from '@/lib/account';
import { link, sync } from '@/lib/connect';
import { finish, forget } from '@/lib/oauth';
import { callbackUrl, COOKIE, cookieOptions, SESSION, who } from '@/lib/visitor';

export const maxDuration = 300;

/** Google sends people back here after connecting YouTube or Gmail and after signing in. The address says youtube because it is the one registered with Google. */
export async function GET(req: NextRequest) {
  const { id, user } = await who(req.cookies), { purpose, code, verifier, nonce } = finish(req, id);
  const to = (path: string) => forget(NextResponse.redirect(new URL(path, req.url)));
  if (purpose === 'login') {
    if (!code) return to('/signin?note=cancelled');
    try {
      const token = await signIn(await googleSignIn(code, callbackUrl(req), nonce, verifier), { id, user });
      const r = to(user ? '/settings#account' : '/');
      if (token) { r.cookies.set(SESSION, token, cookieOptions(90)); r.cookies.delete(COOKIE); }
      return r;
    } catch (e) { console.error('google sign-in', (e as Error).message); return to(`/signin?note=${(e as Error).message === 'taken' ? 'taken' : 'failed'}`); }
  }
  if (!code || !id || (purpose === 'email' && !user)) return to('/connectors?note=cancelled');
  let account: string;
  try { account = await link(id, purpose, code, callbackUrl(req), verifier); } catch (e) { const m = (e as Error).message; console.error(purpose, 'link', m); return to(`/connectors?note=${m === 'most' ? 'most' : `failed-${purpose}`}`); }
  after(() => sync(account)); // the person goes straight back to the app while this runs
  return to('/connectors');
}

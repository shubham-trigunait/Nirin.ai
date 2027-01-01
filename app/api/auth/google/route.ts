import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { googleReady, googleScopes } from '@/lib/account';
import { callbackUrl, cookieOptions } from '@/lib/visitor';

/** Sends the person to Google to sign in. Asks for name and email, and for gender and birthday once Google has approved that. */
export async function GET(req: NextRequest) {
  if (!googleReady()) return NextResponse.redirect(new URL('/signin?note=failed', req.url));
  const state = `login.${randomUUID()}`;
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: callbackUrl(req), response_type: 'code', scope: googleScopes(), prompt: 'select_account', state, nonce: state })}`);
  res.cookies.set('yt_state', state, { ...cookieOptions(1), maxAge: 600, path: '/api/connect/youtube' });
  return res;
}

import { createHash, randomBytes } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { callbackUrl, cookieOptions, hash } from './visitor';

/** A trip to Google and back. The cookie ties the reply to this browser, this purpose and this person, and proves the code was meant for us (PKCE). */
const NAME = 'yt_state', PATH = '/api/connect/youtube';
export type Purpose = 'login' | 'youtube' | 'email';
const short = (s: string) => hash(s).slice(0, 24);

export function begin(req: NextRequest, purpose: Purpose, person: string, ask: Record<string, string>) {
  const state = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: callbackUrl(req), response_type: 'code', state, nonce: short(state),
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', ...ask })}`);
  res.cookies.set(NAME, [purpose, state, verifier, short(person)].join('.'), { ...cookieOptions(1), maxAge: 600, path: PATH });
  return res;
}
export const forget = <T extends NextResponse>(res: T): T => { res.cookies.delete({ name: NAME, path: PATH }); return res; };

/** What the cookie says this trip was for, and the code if everything matches. */
export function finish(req: NextRequest, person: string): { purpose: Purpose; code: string | null; verifier: string; nonce: string } {
  const [purpose = '', state = '', verifier = '', who = ''] = (req.cookies.get(NAME)?.value ?? '').split('.'), p = req.nextUrl.searchParams, code = p.get('code');
  const known = ['login', 'youtube', 'email'].includes(purpose), good = known && !!state && p.get('state') === state && !!verifier && who === short(person);
  return { purpose: known ? (purpose as Purpose) : 'youtube', code: good && code ? code : null, verifier, nonce: short(state) };
}

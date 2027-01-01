import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { callbackUrl, identify } from '@/lib/visitor';

/** Sends the person to Google's own sign-in, asking only to view their YouTube account. */
export async function GET(req: NextRequest) {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id || !process.env.GOOGLE_CLIENT_SECRET) return NextResponse.redirect(new URL('/settings?note=youtube-off', req.url));
  const state = randomUUID();
  const { remember } = identify(req);
  const res = remember(NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: id, redirect_uri: callbackUrl(req), response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube.readonly', access_type: 'online', state })}`));
  res.cookies.set('yt_state', state, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 600, path: '/api/connect/youtube' });
  return res;
}

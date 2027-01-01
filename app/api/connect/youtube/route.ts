import { randomUUID } from 'node:crypto';
import { after, type NextRequest, NextResponse } from 'next/server';
import { connection, SCOPE, sync, unlink, youtubeReady } from '@/lib/connect';
import { q } from '@/lib/db';
import { callbackUrl, identify } from '@/lib/visitor';

export const maxDuration = 300;

/** Sends the person to Google's own sign-in page, asking only to view their YouTube account. */
export async function GET(req: NextRequest) {
  if (!youtubeReady()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  const state = randomUUID(), { remember } = await identify(req);
  const res = remember(NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: callbackUrl(req), response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state })}`));
  res.cookies.set('yt_state', state, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, maxAge: 600, path: '/api/connect/youtube' });
  return res;
}

/** Update now. */
export async function POST(req: NextRequest) {
  const { id } = await identify(req), c = await connection(id);
  if (!c) return NextResponse.json({ error: 'YouTube is not connected' }, { status: 400 });
  if (c.state === 'lapsed') return NextResponse.json({ error: 'Connect YouTube again first' }, { status: 400 });
  if (c.state === 'updating' && Date.now() - +new Date(c.note) < 10 * 60_000) return NextResponse.json({ error: 'An update is already running' }, { status: 429 });
  const wait = c.synced_at ? 30 - Math.floor((Date.now() - +new Date(c.synced_at)) / 60_000) : 0;
  if (c.state === 'working' && wait > 0) return NextResponse.json({ error: `Updated just now. Try again in ${wait} min` }, { status: 429 });
  await q(`update connections set state='updating', note=$2 where visitor=$1 and platform='youtube'`, [id, new Date().toISOString()]);
  after(() => sync(id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  await unlink((await identify(req)).id);
  return NextResponse.json({ ok: true });
}

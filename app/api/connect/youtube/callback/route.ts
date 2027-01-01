import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { getJson } from '@/lib/http';
import { callbackUrl, identify } from '@/lib/visitor';

/** Reads the subscription list once, then gives the access back. No Google password or token is kept. */
export async function GET(req: NextRequest) {
  const back = (note: string) => { const r = NextResponse.redirect(new URL(`/settings?note=${note}`, req.url)); r.cookies.delete({ name: 'yt_state', path: '/api/connect/youtube' }); return r; };
  const p = req.nextUrl.searchParams, state = req.cookies.get('yt_state')?.value;
  if (!state || p.get('state') !== state || !p.get('code')) return back('youtube-cancelled');
  const { id, remember } = identify(req);
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(15_000), body: new URLSearchParams({
      code: p.get('code')!, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: callbackUrl(req), grant_type: 'authorization_code' }) });
    const token: any = await res.json();
    if (!res.ok || !token.access_token) throw new Error('No access');
    try {
      const data = await getJson('https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&order=relevance&maxResults=25', { authorization: `Bearer ${token.access_token}` });
      await q(`delete from follows where visitor=$1 and platform='youtube' and via='import'`, [id]);
      for (const s of data.items ?? []) {
        const ch = s.snippet?.resourceId?.channelId;
        if (/^UC[\w-]{22}$/.test(ch ?? '')) await q(`insert into follows (visitor, platform, handle, label, url, via) values ($1,'youtube',$2,$3,$4,'import') on conflict do nothing`, [id, ch, String(s.snippet.title).slice(0, 100), `https://www.youtube.com/channel/${ch}`]);
      }
    } finally { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: token.access_token }) }).catch(() => {}); }
    return remember(back('youtube-done'));
  } catch { return back('youtube-failed'); }
}

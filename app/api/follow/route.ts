import { type NextRequest, NextResponse } from 'next/server';
import { accessToken } from '@/lib/connect';
import { q } from '@/lib/db';
import { identify as readLink } from '@/lib/sources/link';
import { findChannel } from '@/lib/sources/youtube';
import { identify } from '@/lib/visitor';

const MAX = 25;
const clean = (s: string) => s.trim().replace(/^https?:\/\/(www\.|m\.)?(youtube\.com|instagram\.com|x\.com|twitter\.com)\//i, '').replace(/^channel\//, '').replace(/[/?#].*$/, '').replace(/^@/, '');

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const platform = String(b?.platform ?? ''), raw = String(b?.value ?? '').slice(0, 300);
  const { id, remember } = identify(req);
  const fail = (error: string) => NextResponse.json({ error }, { status: 400 });
  try {
    if (platform === 'linkedin') {
      const link = readLink(raw.trim());
      if (link.platform !== 'linkedin') return fail('That is not a LinkedIn link');
      // The author's name is usually in the address: /posts/first-last_some-words-activity-123
      const who = /\/posts\/([^_/]+)_/.exec(decodeURIComponent(new URL(raw.trim()).pathname))?.[1]?.replace(/-[\da-f]{6,}$/, '').replace(/-/g, ' ').replace(/\b[a-z]/g, (m) => m.toUpperCase()) ?? 'a LinkedIn member';
      const [row] = await q<{ id: number }>(
        `insert into items (platform,url,title,creator,embed_id,format,status,published_at) values ('linkedin',$1,$2,$3,$4,$5,'private',now())
         on conflict (url) do update set url=excluded.url returning id`, [link.url, 'LinkedIn post', who, link.embedId, link.format]);
      await q(`insert into reactions (item_id, visitor, saved) values ($1,$2,true) on conflict (item_id, visitor) do update set saved=true, updated_at=now()`, [row.id, id]);
      return remember(NextResponse.json({ message: 'Saved to your Library' }));
    }
    const name = clean(raw);
    let f: { handle: string; label: string; url: string };
    if (platform === 'youtube') {
      if (!/^[\w.·-]{2,40}$/.test(name)) return fail('Use the channel’s @handle');
      const token = process.env.YOUTUBE_API_KEY ? undefined : await accessToken(id);
      if (token === null) return fail('Connect YouTube first');
      const ch = await findChannel(name, token);
      f = { handle: ch.id, label: ch.title, url: `https://www.youtube.com/channel/${ch.id}` };
    } else if (platform === 'instagram' && /^[\w.]{1,30}$/.test(name)) f = { handle: name.toLowerCase(), label: `@${name}`, url: `https://www.instagram.com/${name.toLowerCase()}/` };
    else if (platform === 'x' && /^\w{1,15}$/.test(name)) f = { handle: name.toLowerCase(), label: `@${name}`, url: `https://x.com/${name.toLowerCase()}` };
    else return fail('Use the account’s @username');
    const [{ n }] = await q(`select count(*)::int as n from follows where visitor=$1 and platform=$2 and via='added'`, [id, platform]);
    if (n >= MAX) return fail(`You can follow up to ${MAX} here. Remove one first`);
    await q(`insert into follows (visitor, platform, handle, label, url) values ($1,$2,$3,$4,$5) on conflict (visitor, platform, handle) do update set via='added'`, [id, platform, f.handle, f.label, f.url]);
    return remember(NextResponse.json({ message: `Added ${f.label}. Their informative posts join your feed after the next daily update` }));
  } catch (e) { return fail(e instanceof TypeError ? 'Paste the full link, starting with https://' : (e as Error).message.slice(0, 200)); }
}

export async function DELETE(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const { id } = identify(req);
  // Channels that came from YouTube are remembered as hidden, so the next update does not bring them back.
  await q(`update follows set via='hidden' where visitor=$1 and platform=$2 and via='import' and ($3::text is null or handle=$3::text)`, [id, String(b?.platform), b?.all ? null : String(b?.handle)]);
  if (b?.all) await q(`delete from follows where visitor=$1 and platform=$2 and via='added'`, [id, String(b.platform)]);
  else await q(`delete from follows where visitor=$1 and platform=$2 and handle=$3 and via='added'`, [id, String(b?.platform), String(b?.handle)]);
  return NextResponse.json({ ok: true });
}

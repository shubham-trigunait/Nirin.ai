import { randomBytes } from 'node:crypto';
import { q } from './db';
import { resolveShort } from './http';
import { looksAdult } from './safety';
import { fromLink, identify } from './sources/link';
import { canonical } from './text';

/** Finds the link in whatever another app shared: a bare link, or a sentence with one in it. */
export const findLink = (...parts: string[]) => /https?:\/\/[^\s<>"']+/i.exec(parts.join(' '))?.[0].replace(/[).,!?;:]+$/, '') ?? null;

const NAMES = { instagram: 'Instagram', linkedin: 'LinkedIn', x: 'X', youtube: 'YouTube', web: '' } as const;

/** Saves a link to one person's Library. Nobody else sees it unless it is already in the shared feed. */
export async function keep(visitor: string, ...parts: string[]): Promise<{ id: number; title: string; message: string }> {
  const found = findLink(...parts);
  if (!found) throw new Error('There was no link in that. Share a post, video or page');
  const [{ n }] = await q(`select count(*)::int as n from reactions where visitor=$1 and saved and updated_at > now() - interval '1 day'`, [visitor]);
  if (n >= 200) throw new Error('That is a lot for one day. Try again tomorrow');
  const link = await resolveShort(found), known = identify(link);
  const url = canonical(known.url);
  let [item] = await q<{ id: number; title: string; status: string }>('select id, title, status from items where url=$1', [url]);
  if (item?.status === 'hidden') throw new Error('That one is not available in Nirin');
  if (!item) {
    let c;
    if (known.platform === 'instagram' || known.platform === 'linkedin') {
      // Neither site shares a title. The embedded post shows its owner; LinkedIn's address often holds the name too.
      const person = known.platform === 'linkedin' ? /\/posts\/([^_/]+)_/.exec(decodeURIComponent(new URL(link).pathname))?.[1]?.replace(/-[\da-f]{6,}$/, '').replace(/-/g, ' ').replace(/\b[a-z]/g, (m) => m.toUpperCase()) : undefined;
      c = { ...known, title: `${NAMES[known.platform]} ${known.format === 'short' ? 'reel' : known.format === 'article' ? 'article' : 'post'}`, creator: person ?? `On ${NAMES[known.platform]}`, creatorUrl: null, excerpt: '', thumb: null, publishedAt: new Date().toISOString() };
    } else c = await fromLink(link, '', '');
    if (looksAdult(c.title, c.excerpt)) throw new Error('Nirin does not keep adult content');
    [item] = await q(`insert into items (platform,url,title,excerpt,creator,creator_url,thumb,embed_id,format,status,published_at,tags) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'private',$10::timestamptz,' none ')
      on conflict (url) do update set url=excluded.url returning id, title, status`, [c.platform, url, c.title.slice(0, 200), c.excerpt, c.creator.slice(0, 120), c.creatorUrl, c.thumb, c.embedId, c.format, c.publishedAt]);
  }
  if (item.status === 'rejected') await q(`update items set status='private' where id=$1`, [item.id]);
  await q(`insert into reactions (item_id, visitor, saved) values ($1,$2,true) on conflict (item_id, visitor) do update set saved=true, updated_at=now()`, [item.id, visitor]);
  return { id: item.id, title: item.title, message: 'Saved to your Library' };
}

/** The private address an iPhone Shortcut sends links to. It can add to this person's Library and do nothing else. */
export async function shareKey(visitor: string, fresh = false): Promise<string> {
  const key = randomBytes(18).toString('base64url');
  const [r] = await q<{ key: string }>(`insert into share_keys (visitor, key) values ($1,$2) on conflict (visitor) do update set key = ${fresh ? 'excluded.key' : 'share_keys.key'} returning key`, [visitor, key]);
  return r.key;
}
export async function byShareKey(key: string): Promise<string | null> {
  if (!/^[\w-]{24}$/.test(key)) return null;
  return (await q<{ visitor: string }>('update share_keys set used_at=now() where key=$1 returning visitor', [key]))[0]?.visitor ?? null;
}

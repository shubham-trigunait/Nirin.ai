import { admit, votes } from './admit';
import { q } from './db';
import { searches } from './persona';
import { account, latest, search } from './sources/youtube';
import { summarise } from './summary';
import type { Candidate, Topic } from './types';
import { seal, unseal, vaultReady } from './vault';
import { profile } from './visitor';

export const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
export const youtubeReady = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && vaultReady();
/** YouTube allows 100 searches a day for the whole app. Each person's update uses up to five, and the app's own sources need a few. */
const SEARCHERS = Number(process.env.MAX_DAILY_SEARCHERS || 17);
const HOUR = 3600_000;

export type Connection = { visitor: string; platform: string; name: string; secret: string; state: string; note: string; found: number; synced_at: Date | null; searched_at: Date | null };
export const connection = async (visitor: string) => (await q<Connection>(`select * from connections where visitor=$1 and platform='youtube'`, [visitor]))[0];

class Lapsed extends Error {}
export async function google(params: Record<string, string>): Promise<any> {
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }) });
  const body: any = await res.json().catch(() => null);
  if (body?.error === 'invalid_grant') throw new Lapsed('Google ended this connection');
  if (!res.ok || !body?.access_token) throw new Error(`Google sign-in: ${body?.error ?? res.status}`);
  return body;
}

/** Finishes sign-in. Only the encrypted renewal token is stored. */
export async function link(visitor: string, code: string, redirect: string): Promise<void> {
  const t = await google({ code, redirect_uri: redirect, grant_type: 'authorization_code' });
  if (!String(t.scope ?? '').split(' ').includes(SCOPE) || !t.refresh_token) throw new Error('YouTube access was not allowed');
  await q(`insert into connections (visitor, platform, secret, state, note) values ($1,'youtube',$2,'updating',$3)
    on conflict (visitor, platform) do update set secret=excluded.secret, state='updating', note=excluded.note, synced_at=null, searched_at=null, created_at=now()`, [visitor, seal(t.refresh_token), new Date().toISOString()]);
}

export async function accessToken(visitor: string): Promise<string | null> {
  const c = await connection(visitor);
  if (!c || c.state === 'lapsed') return null;
  return (await google({ refresh_token: unseal(c.secret), grant_type: 'refresh_token' })).access_token;
}

/** Brings in what is new for one person. Everything still passes the same topic, quality and safety checks as the rest of the app. */
export async function sync(visitor: string): Promise<void> {
  const c = await connection(visitor);
  if (!c) return;
  try {
    const token = (await google({ refresh_token: unseal(c.secret), grant_type: 'refresh_token' })).access_token as string;
    const me = await account(token);
    const mine = new Map([...me.follows.slice(0, 30), ...me.likes.slice(0, 10)].filter((x) => /^UC[\w-]{22}$/.test(x.id)).map((x) => [x.id, x]));
    await q(`delete from follows where visitor=$1 and platform='youtube' and via='import'`, [visitor]);
    for (const x of mine.values()) await q(`insert into follows (visitor, platform, handle, label, url, via) values ($1,'youtube',$2,$3,$4,'import') on conflict do nothing`, [visitor, x.id, x.title.slice(0, 100), `https://www.youtube.com/channel/${x.id}`]);
    const channels = (await q<{ handle: string }>(`select handle from follows where visitor=$1 and platform='youtube' and via <> 'hidden'`, [visitor])).map((f) => f.handle);
    const list: Candidate[] = await latest(channels, token);

    const topics = await q<Topic>('select * from topics order by id'), p = await profile(visitor);
    const [{ n }] = await q(`select count(*)::int as n from connections where searched_at > now() - interval '20 hours' and visitor <> $1`, [visitor]);
    if (n < SEARCHERS && (!c.searched_at || Date.now() - +new Date(c.searched_at) > 20 * HOUR)) {
      await q(`update connections set searched_at=now() where visitor=$1 and platform='youtube'`, [visitor]);
      const chosen = topics.filter((t) => !p.topics.length || p.topics.includes(t.id));
      for (const s of searches(p.answers, chosen, Math.floor(Date.now() / 86400_000))) {
        try { list.push(...(await search(s.text, s.length, token)).slice(0, 12).map((v) => ({ ...v, sourceTopicId: s.topicId }))); } catch { break; } // the day's allowance is used up
      }
    }
    const { bodies, urls } = await admit(list, topics, await votes(), 200);
    const picked = await q(`insert into picks (visitor, item_id) select $1, id from items where status='published' and url in (select jsonb_array_elements_text($2::text::jsonb)) on conflict do nothing returning item_id`, [visitor, JSON.stringify(urls)]);
    await q(`update connections set name=$2, state='working', note='', found=$3, synced_at=now() where visitor=$1 and platform='youtube'`, [visitor, me.name.slice(0, 100), picked.length]);
    await summarise(bodies);
  } catch (e) {
    const gone = e instanceof Lapsed;
    console.error('youtube sync', (e as Error).message);
    await q(`update connections set state=$2, note=$3, synced_at=now() where visitor=$1 and platform='youtube'`, [visitor, gone ? 'lapsed' : 'problem', (e as Error).message.slice(0, 200)]);
  }
}

/** Called by the daily job. Stops early enough to leave time for the rest. */
export async function syncAll(): Promise<number> {
  if (!youtubeReady()) return 0;
  const due = await q<{ visitor: string }>(`select visitor from connections where platform='youtube' and state <> 'lapsed' and (synced_at is null or synced_at < now() - interval '18 hours') order by synced_at nulls first limit 40`);
  const stop = Date.now() + 90_000;
  let done = 0;
  for (const d of due) { if (Date.now() > stop) break; await sync(d.visitor); done++; }
  return done;
}

export async function unlink(visitor: string): Promise<void> {
  const c = await connection(visitor);
  if (c) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ token: unseal(c.secret) }) }).catch(() => {});
  await q(`delete from connections where visitor=$1 and platform='youtube'`, [visitor]);
  await q(`delete from follows where visitor=$1 and platform='youtube' and via <> 'added'`, [visitor]);
  await q('delete from picks where visitor=$1', [visitor]);
}

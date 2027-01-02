import { createHash, randomUUID } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { admit, votes } from './admit';
import { classify } from './classify';
import { q } from './db';
import { judge } from './own';
import { searches } from './persona';
import { inbox, letters } from './sources/gmail';
import { account, latest, search } from './sources/youtube';
import { summarise } from './summary';
import type { Candidate, Topic } from './types';
import { begin as start } from './oauth';
import { isOld, seal, unseal, vaultReady } from './vault';
import { profile } from './visitor';

export const SCOPES = { youtube: 'https://www.googleapis.com/auth/youtube.readonly', email: 'https://www.googleapis.com/auth/gmail.readonly' } as const;
export type Kind = keyof typeof SCOPES;
const clientReady = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && vaultReady();
/** Reading mail needs its own approval from Google, so it stays off until someone has set that up. */
export const ready: Record<Kind, () => boolean> = { youtube: clientReady, email: () => clientReady() && process.env.GMAIL === 'on' };
/**
 * Until Google approves the app, it turns away everyone who is not on its list of test users. Others are not offered a button that would fail.
 * CONNECT_OPEN=on offers it to everyone, once the app is published at Google. CONNECT_TESTERS lists the test users' addresses.
 * A published app that Google has not verified may be allowed by 100 accounts in its whole life, and running out can switch off Google sign-in
 * as well. So new people are turned away before that. Set CONNECT_MAX much higher once verified.
 */
export async function mayConnect(visitor: string): Promise<boolean> {
  if (process.env.CONNECT_OPEN === 'on' && ((await q<{ n: number }>(`select n from tally where name='google_access'`))[0]?.n ?? 0) < Number(process.env.CONNECT_MAX || 80)) return true;
  const list = `${process.env.CONNECT_TESTERS ?? ''},${process.env.CONTACT_EMAIL ?? ''}`.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return !!visitor && ((await connections(visitor)).length > 0 || (await q<{ email: string | null }>('select email from identities where user_id=$1', [visitor])).some((i) => !!i.email && list.includes(i.email.toLowerCase())));
}
/** Accounts of one kind that one person can connect. */
export const MOST = 5;
/** YouTube allows 100 searches a day for the whole app. Each person's update uses up to five, the app's own sources need about ten, and new personal topics use up to eighteen. */
const SEARCHERS = Number(process.env.MAX_DAILY_SEARCHERS || 14);
const HOUR = 3600_000;

export type Connection = { id: string; visitor: string; platform: Kind; account: string; holder: string; name: string; secret: string; state: string; note: string; found: number; synced_at: Date | null; searched_at: Date | null };
export const connections = (visitor: string) => q<Connection>('select * from connections where visitor=$1 order by created_at, id', [visitor]);
const one = async (id: string) => (await q<Connection>('select * from connections where id=$1', [id]))[0];
export const isStuck = (c: Connection) => c.state === 'updating' && Date.now() - +new Date(c.note) > 10 * 60_000;

class Lapsed extends Error {}
export async function google(params: Record<string, string>): Promise<any> {
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }) });
  const body: any = await res.json().catch(() => null);
  if (body?.error === 'invalid_grant') throw new Lapsed('Google ended this connection');
  if (!res.ok || !body?.access_token) throw new Error(`Google sign-in: ${body?.error ?? res.status}`);
  return body;
}
async function renew(c: Connection): Promise<string> {
  const secret = unseal(c.secret, c.id), t = await google({ refresh_token: secret, grant_type: 'refresh_token' });
  // Google sometimes replaces the renewal token. Ones sealed the older way are sealed again.
  if (t.refresh_token || isOld(c.secret)) await q('update connections set secret=$2 where id=$1 and secret=$3', [c.id, seal(t.refresh_token ?? secret, c.id), c.secret]);
  return t.access_token;
}

/** Sends the person to Google to choose an account. Always offers the choice, so that a second one can be added. */
export const begin = (req: NextRequest, kind: Kind, visitor: string) => start(req, kind, visitor, { scope: `openid ${SCOPES[kind]}`, access_type: 'offline', prompt: 'select_account consent' });

/** Finishes sign-in and returns the connection's ID. Connecting the same account again renews it. Only the encrypted renewal token is stored. */
export async function link(visitor: string, kind: Kind, code: string, redirect: string, verifier: string): Promise<string> {
  const t = await google({ code, redirect_uri: redirect, code_verifier: verifier, grant_type: 'authorization_code' });
  if (!String(t.scope ?? '').split(' ').includes(SCOPES[kind]) || !t.refresh_token) throw new Error('access was not allowed');
  const holder = String(JSON.parse(Buffer.from(String(t.id_token ?? '').split('.')[1] ?? '', 'base64url').toString('utf8') || '{}').sub ?? '');
  const me = kind === 'email' ? { id: await inbox(t.access_token), name: '' } : await account(t.access_token);
  const key = me.id || holder;
  if (!key) throw new Error('the account could not be read');
  // Connections from before several accounts were possible do not know their account yet.
  if (kind === 'youtube') await q(`update connections set account=$2 where visitor=$1 and platform='youtube' and account='' and name=$3`, [visitor, key, me.name]);
  const had = await connections(visitor);
  // Counted again if someone disconnects and returns, which errs on the safe side and needs no record of who they were.
  if (!holder || !(await q('select 1 from connections where holder=$1 limit 1', [holder])).length) await q(`update tally set n = n + 1 where name='google_access'`);
  if (!had.some((c) => c.platform === kind && c.account === key) && had.filter((c) => c.platform === kind).length >= MOST) throw new Error('most');
  const mine = had.find((c) => c.platform === kind && c.account === key)?.id ?? randomUUID();
  const [{ id }] = await q<{ id: string }>(`insert into connections (id, visitor, platform, account, holder, name, secret, state, note) values ($8,$1,$2,$3,$4,$5,$6,'updating',$7)
    on conflict (visitor, platform, account) do update set secret=excluded.secret, holder=excluded.holder, name=excluded.name, state='updating', note=excluded.note returning id`,
    [visitor, kind, key, holder, (me.name || key).slice(0, 100), seal(t.refresh_token, mine), new Date().toISOString(), mine]);
  if (id !== mine) await q('update connections set secret=$2 where id=$1', [id, seal(t.refresh_token, id)]); // the same account was connected twice at once
  return id;
}

export async function accessToken(visitor: string): Promise<string | null> {
  const c = (await connections(visitor)).find((x) => x.platform === 'youtube' && x.state !== 'lapsed');
  return c ? renew(c) : null;
}

/** Brings in what is new from one account. */
export async function sync(id: string): Promise<void> {
  const c = await one(id);
  if (!c) return;
  try {
    const token = await renew(c), { found, name } = c.platform === 'email' ? await syncMail(c, token) : await syncYouTube(c, token);
    await q(`update connections set name=$2, state='working', note='', found=$3, synced_at=now() where id=$1`, [id, name.slice(0, 100), found]);
  } catch (e) {
    console.error(c.platform, 'sync', (e as Error).message);
    await q('update connections set state=$2, note=$3, synced_at=case when $2::text = \'lapsed\' then now() else synced_at end where id=$1', [id, e instanceof Lapsed ? 'lapsed' : 'problem', (e as Error).message.slice(0, 200)]);
  }
}

/** Everything still passes the same topic, quality and safety checks as the rest of the app. */
async function syncYouTube(c: Connection, token: string) {
  const { visitor } = c, me = await account(token);
  if (!c.account && me.id) await q(`update connections set account=$2 where id=$1 and not exists (select 1 from connections x where x.visitor=$3 and x.platform='youtube' and x.account=$2)`, [c.id, me.id, visitor]);
  const mine = new Map([...me.follows.slice(0, 30), ...me.likes.slice(0, 10)].filter((x) => /^UC[\w-]{22}$/.test(x.id)).map((x) => [x.id, x]));
  await q(`delete from follows where visitor=$1 and platform='youtube' and via='import' and source in ($2, '')`, [visitor, c.id]);
  for (const x of mine.values()) await q(`insert into follows (visitor, platform, handle, label, url, via, source) values ($1,'youtube',$2,$3,$4,'import',$5) on conflict do nothing`, [visitor, x.id, x.title.slice(0, 100), `https://www.youtube.com/channel/${x.id}`, c.id]);
  // This account's channels and the ones added by hand. Another connected account looks after its own.
  const channels = (await q<{ handle: string }>(`select handle from follows where visitor=$1 and platform='youtube' and (via='added' or (via='import' and source=$2))`, [visitor, c.id])).map((f) => f.handle);
  const list: Candidate[] = await latest(channels, token);

  const topics = await q<Topic>('select * from topics where owner is null or owner=$1 order by id', [visitor]), p = await profile(visitor);
  const extra = new Map<number, Candidate[]>(); // for topics this person added, which never join the shared feed
  const [{ n, mineToo }] = await q(`select count(distinct visitor) filter (where visitor <> $1)::int as n, count(*) filter (where visitor = $1)::int as "mineToo" from connections where searched_at > now() - interval '20 hours'`, [visitor]);
  if (n < SEARCHERS && !mineToo) { // one round of searches a day per person, however many accounts
    await q('update connections set searched_at=now() where id=$1', [c.id]);
    const chosen = topics.filter((t) => !p.topics.length || p.topics.includes(t.id));
    const own = chosen.filter((t) => t.owner), day = Math.floor(Date.now() / 86400_000);
    const wanted = [...own.slice(0, 3).map((t) => ({ text: t.name, length: 'medium' as const, topicId: t.id })), ...searches(p.answers, chosen.filter((t) => !t.owner), day)].slice(0, 5);
    for (const s of wanted) {
      try {
        const videos = (await search(s.text, s.length, token)).slice(0, 12).map((v) => ({ ...v, sourceTopicId: s.topicId }));
        if (own.some((t) => t.id === s.topicId)) extra.set(s.topicId!, videos); else list.push(...videos);
      } catch { break; } // the day's allowance is used up
    }
  }
  for (const [id, videos] of extra) await judge(topics.find((t) => t.id === id)!, videos, 15);
  const { bodies, urls } = await admit(list, topics.filter((t) => !t.owner), await votes(), 200);
  const picked = await q(`insert into picks (visitor, item_id, source) select $1, id, $3 from items where status='published' and url in (select jsonb_array_elements_text($2::text::jsonb)) on conflict do nothing returning item_id`, [visitor, JSON.stringify(urls), c.id]);
  await summarise(bodies);
  return { found: picked.length, name: me.name };
}

/** Newsletters become items with status 'mail' and an owner. Nobody else can be shown them, and the letter's text is dropped once summarised. */
async function syncMail(c: Connection, token: string) {
  const first = Date.now() - 14 * 24 * HOUR, since = new Date(c.synced_at ? Math.max(first, +new Date(c.synced_at) - 24 * HOUR) : first);
  const known = await q<{ ref: string }>('select ref from items where source=$1', [c.id]);
  const hidden = await q<{ handle: string }>(`select handle from follows where visitor=$1 and platform='email' and via='hidden'`, [c.visitor]);
  const list = await letters(token, c.account, since, { messages: new Set(known.map((k) => k.ref)), senders: new Set(hidden.map((h) => h.handle)) });
  const topics = await q<Topic>('select * from topics where owner is null or owner=$1 order by id', [c.visitor]), { verdicts } = await classify(list, topics, { liked: [], disliked: [] });
  const bodies = new Map<number, string>();
  for (const [i, l] of list.entries()) {
    const v = verdicts[i];
    if (v.topicId == null || v.score < 40) continue; // a lower bar than for strangers' posts, because they subscribed
    const own = createHash('sha256').update(`${c.id} ${l.message}`).digest('hex').slice(0, 16); // two people can get the same letter, and addresses are unique
    const [row] = await q<{ id: number }>(`insert into items (platform,url,title,excerpt,creator,format,topic_id,score,reason,status,published_at,tags,judged_by,owner,source,ref)
      values ('email',$1,$2,$3,$4,'article',$5,$6,$7,'mail',$8::timestamptz,$9,$10,$11,$12,$13) on conflict (url) do nothing returning id`,
      [l.url.includes('#') ? `${l.url}?n=${own}` : `${l.url}#${own}`, l.title, l.excerpt, l.creator, v.topicId, v.score, v.reason, l.publishedAt, v.tags || ' none ', v.by, c.visitor, c.id, l.message]);
    if (!row) continue;
    bodies.set(row.id, l.body!);
    await q(`insert into follows (visitor, platform, handle, label, url, via, source) values ($1,'email',$2,$3,$4,'import',$5) on conflict (visitor, platform, handle) do update set label=excluded.label, created_at=now()`, [c.visitor, l.sender, l.creator, `mailto:${l.sender}`, c.id]);
  }
  await summarise(bodies);
  return { found: bodies.size, name: c.account };
}

/** Called by the daily job. Stops early enough to leave time for the rest. */
export async function syncAll(): Promise<number> {
  const due = (await q<Connection>(`select * from connections where state <> 'lapsed' and (synced_at is null or synced_at < now() - interval '18 hours') order by synced_at nulls first limit 40`)).filter((c) => ready[c.platform]?.());
  const stop = Date.now() + 90_000;
  let done = 0;
  for (const d of due) { if (Date.now() > stop) break; await sync(d.id); done++; }
  return done;
}

/** Ends one connection and deletes what it brought in. */
export async function unlink(visitor: string, id: string): Promise<void> {
  const all = await connections(visitor), c = all.find((x) => x.id === id);
  if (!c) return;
  // Google withdraws every permission an account gave the app at once, so wait while the same Google account is still used here.
  if (!c.holder || !all.some((x) => x.id !== id && x.holder === c.holder)) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ token: unseal(c.secret, c.id) }) }).catch(() => {});
  await q('delete from connections where id=$1', [id]);
  await q('delete from items where owner=$1 and source=$2', [visitor, id]);
  const last = !all.some((x) => x.id !== id && x.platform === c.platform);
  await q(`delete from follows where visitor=$1 and platform=$2 and ((via='import' and source in ($3, '')) or (via='hidden' and $4::boolean))`, [visitor, c.platform, id, last]);
  await q(`delete from picks where visitor=$1 and source in ($2, '')`, [visitor, id]);
}
export async function unlinkAll(visitor: string) { for (const c of await connections(visitor)) await unlink(visitor, c.id); }

import { randomBytes, randomUUID } from 'node:crypto';
import { google } from './connect';
import { q } from './db';
import { MOST_OWN } from './own';
import { hash, profile, save, type User } from './visitor';

export { googleReady, phoneReady, signInReady } from './ways';

export type Identity = { provider: 'google' | 'email' | 'phone'; subject: string; label: string; name: string; email?: string; gender?: string; born?: string };

/** Google shares gender and birthday only through two extra permissions that it must approve first. Until then, asking would block everyone who is not a listed test user. */
const MORE = ['https://www.googleapis.com/auth/user.birthday.read', 'https://www.googleapis.com/auth/user.gender.read'];
export const googleScopes = () => ['openid', 'email', 'profile', ...(process.env.GOOGLE_PROFILE === 'on' ? MORE : [])].join(' ');

/** Best effort: people can untick these permissions, hide their birth year or leave them empty. The form then asks. */
async function more(token: string): Promise<{ gender?: string; born?: string }> {
  try {
    const r = await fetch('https://people.googleapis.com/v1/people/me?personFields=birthdays,genders', { cache: 'no-store', signal: AbortSignal.timeout(8_000), headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) { console.error('google people', r.status); return {}; }
    const p: any = await r.json(), d = (p.birthdays ?? []).map((b: any) => b.date).find((x: any) => x?.year && x.month && x.day), g = p.genders?.[0]?.value;
    return { gender: g === 'male' || g === 'female' ? g : undefined, born: d && `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` };
  } catch (e) { console.error('google people', (e as Error).name); return {}; }
}

/** The ID token comes straight from Google over an encrypted connection, so its claims are checked but its signature need not be. */
export async function googleSignIn(code: string, redirect: string, nonce: string, verifier: string): Promise<Identity> {
  const t = await google({ code, redirect_uri: redirect, code_verifier: verifier, grant_type: 'authorization_code' });
  const c = JSON.parse(Buffer.from(String(t.id_token).split('.')[1], 'base64url').toString('utf8'));
  if (c.aud !== process.env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.exp * 1000 < Date.now() || c.nonce !== nonce || !c.sub) throw new Error('Google reply did not match');
  const email = String(c.email ?? '').toLowerCase();
  // Google vouches for an address only when it runs the mailbox. Others could have changed hands since.
  const sure = c.email_verified === true && (email.endsWith('@gmail.com') || !!c.hd);
  return { provider: 'google', subject: String(c.sub), label: (email || 'Google account').slice(0, 200), name: String(c.name ?? c.given_name ?? '').slice(0, 80), email: sure ? email : undefined,
    ...(MORE.some((s) => String(t.scope ?? '').includes(s)) ? await more(t.access_token) : {}) };
}

/** Topics added before signing in come along, up to the limit. */
async function mergeTopics(from: string, to: string) {
  const free = MOST_OWN - (await q('select 1 from topics where owner=$1', [to])).length;
  const moved = (await q<{ id: number }>(`update topics t set owner=$2 where id in (select id from topics x where owner=$1 and not exists (select 1 from topics y where y.owner=$2 and lower(y.name)=lower(x.name)) order by id limit ${Math.max(0, free)}) returning id`, [from, to])).map((t) => t.id);
  await q('delete from topics where owner=$1', [from]);
  const me = await profile(to);
  if (moved.length && me.started && me.topics.length) await save(to, { ...me, topics: [...new Set([...me.topics, ...moved])] });
}

/** Moves what this browser collected before signing in to the account, without overwriting what the account has. */
async function merge(from: string, to: string) {
  if (!from || from === to) return;
  await q(`update profiles set visitor=$2 where visitor=$1 and not exists (select 1 from profiles where visitor=$2)`, [from, to]);
  await q(`update connections c set visitor=$2 where visitor=$1 and not exists (select 1 from connections x where x.visitor=$2 and x.platform=c.platform and x.account=c.account)`, [from, to]);
  await q('delete from items where owner=$1 and source in (select id from connections where visitor=$1)', [from]); // the account already has these inboxes
  await q('update items set owner=$2 where owner=$1', [from, to]);
  await q(`insert into reactions (item_id, visitor, vote, saved, updated_at) select item_id, $2, vote, saved, updated_at from reactions where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into follows (visitor, platform, handle, label, url, via, last_run, created_at, source) select $2, platform, handle, label, url, via, last_run, created_at, source from follows where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into views (visitor, item_id, at, stay, useful) select $2, item_id, at, stay, useful from views where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into picks (visitor, item_id, created_at, source) select $2, item_id, created_at, source from picks where visitor=$1 on conflict do nothing`, [from, to]);
  await mergeTopics(from, to);
  await q(`insert into learned (visitor, item_id, day, at) select $2, item_id, day, at from learned where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into days (visitor, day, seconds, rested) select $2, day, seconds, rested from days where visitor=$1 on conflict do nothing`, [from, to]);
  for (const t of ['profiles', 'connections', 'reactions', 'follows', 'views', 'picks', 'share_keys', 'learned', 'days']) await q(`delete from ${t} where visitor=$1`, [from]);
}

/** Signs in, signs up, or adds a sign-in method to the account in use. Returns a new session token, or null when already signed in. */
export async function signIn(who: Identity, now: { id: string; user: User | null }): Promise<string | null> {
  const find = async () => (await q<{ user_id: string }>('select user_id from identities where provider=$1 and subject=$2', [who.provider, who.subject]))[0]?.user_id;
  const add = (user: string) => q('insert into identities (provider, subject, label, email, user_id) values ($1,$2,$3,$4,$5) on conflict do nothing', [who.provider, who.subject, who.label, who.email ?? null, user]);
  const known = await find();
  // The same proven address means the same person, whether they used Google or an email code.
  let owner = known ?? (who.email ? (await q<{ user_id: string }>('select user_id from identities where email=$1 order by created_at limit 1', [who.email]))[0]?.user_id : undefined);
  if (now.user) {
    if (owner && owner !== now.user.id) throw new Error('taken');
    if (!known) await add(now.user.id);
    return null;
  }
  if (!owner) {
    const id = now.id || randomUUID(); // what this browser already has becomes the account
    await q('insert into users (id, name, gender, born) values ($1,$2,$3,$4::text::date) on conflict do nothing', [id, who.name, who.gender ?? '', who.born ?? null]);
    await add(id);
    owner = (await find())!;
    if (owner !== id) await q('delete from users where id=$1', [id]); // two sign-ins at once: the first one wins
  } else if (!known) await add(owner);
  await merge(now.id, owner);
  const token = randomBytes(32).toString('base64url');
  await q('delete from sessions where expires_at < now()');
  await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '90 days')`, [hash(token), owner]);
  return token;
}

export { allow } from './limit';

/** Turns what people type into an international number. A bare ten-digit number is taken as Indian. */
export function phoneNumber(raw: string): string | null {
  const plus = raw.trim().startsWith('+'), d = raw.replace(/\D/g, '');
  const n = plus ? d : d.length === 10 ? `91${d}` : d.length === 11 && d[0] === '0' ? `91${d.slice(1)}` : d;
  if (n.startsWith('91') && !/^91[6-9]\d{9}$/.test(n)) return null;
  const allowed = (process.env.PHONE_COUNTRIES || '91').split(',').map((c) => c.trim());
  return /^\d{8,15}$/.test(n) && allowed.some((c) => c === '*' || n.startsWith(c)) ? `+${n}` : null;
}

/** Twilio makes, sends and checks the code, so codes never touch our database. */
async function twilio(path: string, form: Record<string, string>): Promise<any> {
  const res = await fetch(`https://verify.twilio.com/v2/Services/${process.env.TWILIO_VERIFY_SID}/${path}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Basic ${Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}` }, body: new URLSearchParams(form) });
  const body: any = await res.json().catch(() => null);
  if (!res.ok && res.status !== 404) { console.error('twilio', res.status, body?.code); throw new Error(res.status === 429 ? 'Too many tries. Wait ten minutes' : 'The code could not be sent. Check the number and try again'); }
  return body;
}
export const sendCode = (to: string) => twilio('Verifications', { To: to, Channel: 'sms' });
export const checkCode = async (to: string, code: string) => (await twilio('VerificationCheck', { To: to, Code: code }))?.status === 'approved';

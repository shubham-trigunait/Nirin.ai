import { randomBytes, randomUUID } from 'node:crypto';
import { google } from './connect';
import { q } from './db';
import { hash, type User } from './visitor';

export const googleReady = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
export const phoneReady = () => !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!process.env.TWILIO_VERIFY_SID;
export const signInReady = () => googleReady() || phoneReady();

export type Identity = { provider: 'google' | 'phone'; subject: string; label: string; name: string };

/** The ID token comes straight from Google over an encrypted connection, so its claims are checked but its signature need not be. */
export async function googleSignIn(code: string, redirect: string, nonce: string): Promise<Identity> {
  const t = await google({ code, redirect_uri: redirect, grant_type: 'authorization_code' });
  const c = JSON.parse(Buffer.from(String(t.id_token).split('.')[1], 'base64url').toString('utf8'));
  if (c.aud !== process.env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.exp * 1000 < Date.now() || c.nonce !== nonce || !c.sub) throw new Error('Google reply did not match');
  return { provider: 'google', subject: String(c.sub), label: String(c.email ?? 'Google account').slice(0, 200), name: String(c.given_name ?? c.name ?? '').slice(0, 80) };
}

/** Moves what this browser collected before signing in to the account, without overwriting what the account has. */
async function merge(from: string, to: string) {
  if (!from || from === to) return;
  await q(`update profiles set visitor=$2 where visitor=$1 and not exists (select 1 from profiles where visitor=$2)`, [from, to]);
  await q(`update connections c set visitor=$2 where visitor=$1 and not exists (select 1 from connections x where x.visitor=$2 and x.platform=c.platform)`, [from, to]);
  await q(`insert into reactions (item_id, visitor, vote, saved, updated_at) select item_id, $2, vote, saved, updated_at from reactions where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into follows (visitor, platform, handle, label, url, via, last_run, created_at) select $2, platform, handle, label, url, via, last_run, created_at from follows where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into views (visitor, item_id, at) select $2, item_id, at from views where visitor=$1 on conflict do nothing`, [from, to]);
  await q(`insert into picks (visitor, item_id, created_at) select $2, item_id, created_at from picks where visitor=$1 on conflict do nothing`, [from, to]);
  for (const t of ['profiles', 'connections', 'reactions', 'follows', 'views', 'picks', 'share_keys']) await q(`delete from ${t} where visitor=$1`, [from]);
}

/** Signs in, signs up, or adds a sign-in method to the account in use. Returns a new session token, or null when already signed in. */
export async function signIn(who: Identity, now: { id: string; user: User | null }): Promise<string | null> {
  const find = async () => (await q<{ user_id: string }>('select user_id from identities where provider=$1 and subject=$2', [who.provider, who.subject]))[0]?.user_id;
  let owner = await find();
  if (now.user) {
    if (owner && owner !== now.user.id) throw new Error('taken');
    if (!owner) await q('insert into identities (provider, subject, label, user_id) values ($1,$2,$3,$4) on conflict do nothing', [who.provider, who.subject, who.label, now.user.id]);
    return null;
  }
  if (!owner) {
    const id = now.id || randomUUID(); // what this browser already has becomes the account
    await q('insert into users (id, name) values ($1,$2) on conflict do nothing', [id, who.name]);
    await q('insert into identities (provider, subject, label, user_id) values ($1,$2,$3,$4) on conflict do nothing', [who.provider, who.subject, who.label, id]);
    owner = (await find())!;
    if (owner !== id) await q('delete from users where id=$1', [id]); // two sign-ins at once: the first one wins
  }
  await merge(now.id, owner);
  const token = randomBytes(32).toString('base64url');
  await q('delete from sessions where expires_at < now()');
  await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '90 days')`, [hash(token), owner]);
  return token;
}

/** Counts an attempt and says whether it is allowed. Keys are hashed, and old rows are removed after a day. */
export async function allow(what: string, most: number, minutes: number): Promise<boolean> {
  const key = hash(what);
  await q(`delete from attempts where at < now() - interval '1 day'`);
  const [{ n }] = await q(`select count(*)::int as n from attempts where what=$1 and at > now() - make_interval(mins => $2::int)`, [key, minutes]);
  if (n >= most) return false;
  await q('insert into attempts (what) values ($1)', [key]);
  return true;
}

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

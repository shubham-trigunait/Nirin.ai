import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { APP_NAME } from './brand';
import { q } from './db';
import { vaultReady } from './vault';

/** Codes by email, sent with Resend. The free plan allows 100 emails a day, so the app stops a little before that. */
export const emailReady = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM && vaultReady();
export const MAX_EMAILS = () => Number(process.env.MAX_EMAILS_PER_DAY || 90);
const lock = (email: string, code: string) => createHmac('sha256', process.env.CRON_SECRET!).update(`code ${email} ${code}`).digest('hex');

export function emailAddress(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  return e.length <= 200 && /^[^\s@<>"',;:\\()[\]]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/.test(e) ? e : null;
}

export async function emailCode(to: string): Promise<void> {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await q('delete from email_codes where expires_at < now()');
  await q(`insert into email_codes (email, code, expires_at) values ($1,$2, now() + interval '10 minutes')
    on conflict (email) do update set code=excluded.code, tries=0, expires_at=excluded.expires_at`, [to, lock(to, code)]);
  const res = await fetch('https://api.resend.com/emails', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: `${code} is your ${APP_NAME} code`,
      text: `Your ${APP_NAME} sign-in code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, you can ignore this email. Never share the code with anyone.` }) });
  if (!res.ok) { console.error('resend', res.status, (await res.json().catch(() => null))?.name); throw new Error('The code could not be sent. Try again, or use Google'); }
}

/** Five tries per code, and each code works once. */
export async function checkEmailCode(email: string, code: string): Promise<boolean> {
  const [r] = await q<{ code: string }>('update email_codes set tries = tries + 1 where email=$1 and tries < 5 and expires_at > now() returning code', [email]);
  if (!r || !timingSafeEqual(Buffer.from(r.code), Buffer.from(lock(email, code)))) return false;
  return (await q('delete from email_codes where email=$1 and code=$2 returning email', [email, r.code])).length === 1;
}

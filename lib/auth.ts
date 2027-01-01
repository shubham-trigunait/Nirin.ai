import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { allow, from } from './limit';

const NAME = 'nirin_admin';
const DAYS = 7, PATH = '/manage';
const secret = () => process.env.ADMIN_PASSWORD ?? '';
/** Short passwords are refused because the login page is public. */
export const passwordReady = () => secret().length >= 12;
/** Signed with CRON_SECRET as well, so that a stolen cookie cannot be used to guess the password. */
const sign = (s: string) => createHmac('sha256', `${process.env.CRON_SECRET ?? ''}|${secret()}`).update(`admin ${s}`).digest('hex');
export const same = (a: string, b: string) => {
  const h = (s: string) => createHmac('sha256', 'compare').update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

export async function isAdmin(): Promise<boolean> {
  if (!passwordReady()) return false;
  const [until, sig] = ((await cookies()).get(NAME)?.value ?? '').split('.');
  return !!sig && Number(until) > Date.now() && same(sig, sign(until));
}
export async function signIn(password: string): Promise<'ok' | 'wrong' | 'wait'> {
  if (!(await allow(`admin ${from(await headers())}`, 8, 15)) || !(await allow('admin-all', 300, 60))) return 'wait';
  await new Promise((r) => setTimeout(r, 700));
  if (!passwordReady() || !same(password, secret())) return 'wrong';
  const until = String(Date.now() + DAYS * 86400_000);
  (await cookies()).set(NAME, `${until}.${sign(until)}`, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, path: PATH, maxAge: DAYS * 86400 });
  return 'ok';
}
export const signOut = async () => { (await cookies()).delete({ name: NAME, path: PATH }); };
export const requireAdmin = async () => { if (!(await isAdmin())) throw new Error('Sign in first'); };

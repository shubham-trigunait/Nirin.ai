import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const NAME = 'sift_admin';
const DAYS = 14;
const secret = () => process.env.ADMIN_PASSWORD ?? '';
/** Short passwords are refused because the login page is public. */
export const passwordReady = () => secret().length >= 12;
const sign = (s: string) => createHmac('sha256', secret()).update(s).digest('hex');
export const same = (a: string, b: string) => {
  const h = (s: string) => createHmac('sha256', 'compare').update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

export async function isAdmin(): Promise<boolean> {
  if (!passwordReady()) return false;
  const [until, sig] = ((await cookies()).get(NAME)?.value ?? '').split('.');
  return !!sig && Number(until) > Date.now() && same(sig, sign(until));
}
export async function signIn(password: string): Promise<boolean> {
  await new Promise((r) => setTimeout(r, 700));
  if (!passwordReady() || !same(password, secret())) return false;
  const until = String(Date.now() + DAYS * 86400_000);
  (await cookies()).set(NAME, `${until}.${sign(until)}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, path: '/', maxAge: DAYS * 86400 });
  return true;
}
export const signOut = async () => { (await cookies()).delete(NAME); };
export const requireAdmin = async () => { if (!(await isAdmin())) throw new Error('Sign in first'); };

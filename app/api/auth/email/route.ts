import { type NextRequest, NextResponse } from 'next/server';
import { signIn } from '@/lib/account';
import { allow, from } from '@/lib/limit';
import { checkEmailCode, emailAddress, emailCode, emailReady, MAX_EMAILS } from '@/lib/mailer';
import { COOKIE, cookieOptions, identify, SESSION } from '@/lib/visitor';

/** Without a code: email one. With a code: check it and sign in. */
export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!emailReady()) return fail('Signing in by email is not ready yet');
  const b = await req.json().catch(() => null), to = emailAddress(String(b?.to ?? '').slice(0, 300));
  if (!to) return fail('Enter a valid email address');
  const ip = from(req.headers);
  try {
    if (b.code === undefined) {
      if (!(await allow(`mail ${to}`, 3, 15)) || !(await allow(`mail-ip ${ip}`, 10, 60))) return fail('Too many codes sent. Try again in a while', 429);
      if (!(await allow('mail-all', MAX_EMAILS(), 1440))) return fail('No more codes can be sent today. Use Google instead', 429);
      await emailCode(to);
      return NextResponse.json({ sent: to });
    }
    const code = String(b.code).replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) return fail('Enter the 6 digits from the email');
    if (!(await allow(`mailcode ${to}`, 15, 60)) || !(await allow(`code-ip ${ip}`, 30, 60))) return fail('Too many tries. Ask for a new code later', 429);
    if (!(await checkEmailCode(to, code))) return fail('That code is not right, or it has expired');
    const token = await signIn({ provider: 'email', subject: to, label: to, name: '', email: to }, await identify(req));
    const res = NextResponse.json({ ok: true });
    if (token) { res.cookies.set(SESSION, token, cookieOptions(90)); res.cookies.delete(COOKIE); }
    return res;
  } catch (e) {
    const m = (e as Error).message;
    return fail(m === 'taken' ? 'That email already belongs to another account' : m.startsWith('The code') ? m : 'That did not work. Try again in a moment');
  }
}

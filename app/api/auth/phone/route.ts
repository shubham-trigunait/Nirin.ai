import { type NextRequest, NextResponse } from 'next/server';
import { checkCode, phoneNumber, phoneReady, sendCode, signIn } from '@/lib/account';
import { allow, from, told } from '@/lib/limit';
import { COOKIE, cookieOptions, identify, SESSION } from '@/lib/visitor';

/** Without a code: text one. With a code: check it and sign in. Every text costs money, so sending is limited in three ways. */
export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!phoneReady()) return fail('Signing in by phone is not ready yet');
  const b = await req.json().catch(() => null), to = phoneNumber(String(b?.to ?? '').slice(0, 30));
  if (!to) return fail('Enter a valid mobile number');
  const ip = from(req.headers);
  try {
    if (b.code === undefined) {
      if (!(await allow(`sms ${to}`, 3, 15)) || !(await allow(`sms-ip ${ip}`, 8, 60))) return fail('Too many codes sent. Try again in a while', 429);
      if (!(await allow('sms-all', Number(process.env.MAX_SMS_PER_DAY || 50), 1440))) return fail('No more codes can be sent today. Use Google instead', 429);
      await sendCode(to);
      return NextResponse.json({ sent: to });
    }
    const code = String(b.code).replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(code)) return fail('Enter the code from the message');
    if (!(await allow(`code ${to}`, 6, 15)) || !(await allow(`code-ip ${ip}`, 30, 60))) return fail('Too many tries. Ask for a new code later', 429);
    if (!(await checkCode(to, code))) return fail('That code is not right, or it has expired');
    const now = await identify(req);
    const token = await signIn({ provider: 'phone', subject: to, label: to, name: '' }, now);
    const res = NextResponse.json({ ok: true });
    if (token) { res.cookies.set(SESSION, token, cookieOptions(90)); res.cookies.delete(COOKIE); }
    return res;
  } catch (e) { const m = (e as Error).message; return fail(m === 'taken' ? 'That number already belongs to another account' : told(e)); }
}

'use client';
import { useState } from 'react';
import { send } from '@/lib/send';

/** Google, mobile number, or both, depending on what is switched on. */
export function SignIn({ google, phone, adding }: { google: boolean; phone: boolean; adding?: boolean }) {
  const [step, setStep] = useState<'start' | 'phone' | 'code'>(google || adding ? 'start' : 'phone');
  const [to, setTo] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const go = async (body: { phone: string; code?: string }, ok: (r: any) => void) => {
    setBusy(true); setNote('');
    try { ok(await send('/api/auth/phone', body)); } catch (e) { setNote((e as Error).message); setBusy(false); }
  };
  return (
    <div className="signin">
      {google && step === 'start' && <a className="solid" href="/api/auth/google">{adding ? 'Add Google' : 'Continue with Google'}</a>}
      {phone && step === 'start' && <button className="pill" onClick={() => setStep('phone')}>{adding ? 'Add mobile number' : 'Use mobile number'}</button>}
      {phone && step === 'phone' && (
        <form onSubmit={(e) => { e.preventDefault(); const n = String(new FormData(e.currentTarget).get('phone')); go({ phone: n }, (r) => { setTo(r.sent); setStep('code'); setBusy(false); }); }}>
          <label>Mobile number<input name="phone" type="tel" autoComplete="tel" placeholder="98765 43210" required autoFocus /></label>
          <button className="solid" disabled={busy}>{busy ? 'Sending' : 'Text me a code'}</button>
        </form>)}
      {step === 'code' && (
        <form onSubmit={(e) => { e.preventDefault(); go({ phone: to, code: String(new FormData(e.currentTarget).get('code')) }, () => { location.href = adding ? '/settings#account' : '/'; }); }}>
          <label>Code sent to {to}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus /></label>
          <button className="solid" disabled={busy}>{busy ? 'Checking' : 'Sign in'}</button>
          <button type="button" className="link" onClick={() => { setStep('phone'); setNote(''); }}>Use a different number</button>
        </form>)}
      {note && <p className="note bad" role="alert">{note}</p>}
      {(google || adding) && step === 'phone' && <button className="link" onClick={() => { setStep('start'); setNote(''); }}>Back</button>}
    </div>
  );
}

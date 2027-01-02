'use client';
import { useState } from 'react';
import { send } from '@/lib/send';

const WAYS = {
  email: { use: 'Use email', add: 'Add email', label: 'Email address', ask: 'Email me a code', other: 'Use a different email', input: { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' } },
  phone: { use: 'Use mobile number', add: 'Add mobile number', label: 'Mobile number', ask: 'Text me a code', other: 'Use a different number', input: { type: 'tel', autoComplete: 'tel', placeholder: '98765 43210' } },
} as const;
type Way = keyof typeof WAYS;

/** Google, email or mobile number, depending on what is switched on. */
export function SignIn({ google, email, phone, adding }: { google: boolean; email: boolean; phone: boolean; adding?: boolean }) {
  const ways = [email && 'email', phone && 'phone'].filter(Boolean) as Way[];
  const only = !google && !adding && ways.length === 1; // nothing to choose between
  const [way, setWay] = useState<Way | null>(only ? ways[0] : null), [sent, setSent] = useState('');
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const go = async (body: { to: string; code?: string }, ok: (r: any) => void) => {
    setBusy(true); setNote('');
    try { ok(await send(`/api/auth/${way}`, body)); } catch (e) { setNote((e as Error).message); setBusy(false); }
  };
  const w = way && WAYS[way];
  return (
    <div className="signin">
      {!w && google && <a className="google" href="/api/auth/google"><img src="/google.svg" width={20} height={20} alt="" />Continue with Google</a>}
      {!w && ways.map((k) => <button key={k} className="pill" onClick={() => setWay(k)}>{adding ? WAYS[k].add : WAYS[k].use}</button>)}
      {w && !sent && (
        <form key="to" onSubmit={(e) => { e.preventDefault(); go({ to: String(new FormData(e.currentTarget).get('to')) }, (r) => { setSent(r.sent); setBusy(false); }); }}>
          <label>{w.label}<input name="to" {...w.input} required autoFocus /></label>
          <button className="solid" disabled={busy}>{busy ? 'Sending' : w.ask}</button>
        </form>)}
      {w && sent && (
        <form key="code" onSubmit={(e) => { e.preventDefault(); go({ to: sent, code: String(new FormData(e.currentTarget).get('code')) }, () => { location.href = adding ? '/settings#account' : '/'; }); }}>
          <label>Code sent to {sent}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus /></label>
          <button className="solid" disabled={busy}>{busy ? 'Checking' : 'Sign in'}</button>
          <button type="button" className="link" onClick={() => { setSent(''); setNote(''); }}>{w.other}</button>
        </form>)}
      {note && <p className="note bad" role="alert">{note}</p>}
      {w && !sent && !only && <button className="link" onClick={() => { setWay(null); setNote(''); }}>Back</button>}
    </div>
  );
}

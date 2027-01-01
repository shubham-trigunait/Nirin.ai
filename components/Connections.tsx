'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { send } from '@/lib/send';

type F = { platform: string; handle: string; label: string };
type Row = { id: string; name: string; about: string; field: string; on: boolean; off: string; connect?: boolean };

export function Connections({ rows, follows }: { rows: Row[]; follows: F[] }) {
  const router = useRouter();
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const act = async (id: string, body: unknown, method = 'POST') => {
    setBusy(id);
    try { const r = await send('/api/follow', body, method); setNote({ [id]: r.message ?? '' }); router.refresh(); return true; }
    catch (e) { setNote({ [id]: (e as Error).message }); return false; } finally { setBusy(''); }
  };
  return <div className="conns">{rows.map((r) => { const mine = follows.filter((f) => f.platform === r.id); return (
    <details key={r.id}>
      <summary><strong>{r.name}</strong><span>{!r.on ? 'Not switched on yet' : mine.length ? `Following ${mine.length}` : 'Add'}</span></summary>
      <p>{r.on ? r.about : r.off}</p>
      {r.on && <>
        {r.connect && <a className="solid" href="/api/connect/youtube">Connect YouTube account</a>}
        <form onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; if (await act(r.id, { platform: r.id, value: new FormData(form).get('value') })) form.reset(); }}>
          <input name="value" aria-label={r.field} placeholder={r.field} required autoCapitalize="none" autoCorrect="off" /><button className="solid" disabled={busy === r.id}>Add</button></form>
        {mine.length > 0 && <ul>{mine.map((f) => <li key={f.handle}><span>{f.label}</span><button className="link" onClick={() => act(r.id, { platform: r.id, handle: f.handle }, 'DELETE')}>Remove</button></li>)}</ul>}
        {mine.length > 1 && <button className="link" onClick={() => act(r.id, { platform: r.id, all: true }, 'DELETE')}>Remove all</button>}
      </>}
      <p className="note" role="status">{note[r.id]}</p>
    </details>); })}</div>;
}

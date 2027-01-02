'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';
import { Icon } from './Icons';

type Follow = { platform: string; handle: string; label: string };
export type Linked = { id: string; platform: string; state: 'updating' | 'working' | 'problem' | 'lapsed'; name: string; found: number; when: string };
/** ready: accounts can be connected. on: names can be added by hand. */
type Row = { id: string; name: string; icon: string; account: boolean; ready: boolean; on: boolean; about: string; field: string; thing: string };

/** One plain list. Everything else waits behind a tap. */
export function Connectors({ rows, follows, linked, most }: { rows: Row[]; follows: Follow[]; linked: Linked[]; most: number }) {
  const router = useRouter();
  const [open, setOpen] = useState('');
  const busy = linked.some((c) => c.state === 'updating');
  useEffect(() => { if (!busy) return; const t = setInterval(() => router.refresh(), 5000); return () => clearInterval(t); }, [busy, router]);
  const status = (r: Row, mine: Linked[]) => {
    if (mine.length) return mine.some((c) => c.state === 'updating') ? `Finding ${r.thing}s` : mine.some((c) => c.state === 'lapsed') ? 'Needs reconnecting' : mine.some((c) => c.state === 'problem') ? 'Last update did not finish' : mine.length > 1 ? `${mine.length} accounts` : 'Connected';
    if (r.account) return !r.ready ? (r.on ? 'Add channels' : 'Coming soon') : r.id === 'email' ? 'Newsletters you subscribe to' : 'Channels you follow';
    const n = follows.filter((f) => f.platform === r.id).length;
    return !r.on ? 'Coming soon' : r.id === 'linkedin' ? 'Save posts by link' : n ? `${n} added` : 'Add creators';
  };
  const row = rows.find((r) => r.id === open);
  return (
    <>
      <ul className="conn">{rows.map((r) => {
        const mine = linked.filter((c) => c.platform === r.id), link = r.account && r.ready && !mine.length, dead = r.account ? !r.ready && !mine.length && !r.on : !r.on;
        return (
          <li key={r.id} data-dead={dead || undefined}>
            <button className="connrow" disabled={dead} onClick={() => setOpen(r.id)} aria-haspopup="dialog">
              <i><Icon name={r.icon} /></i><span><strong>{r.name}</strong><small>{status(r, mine)}</small></span>{!link && !dead && <Icon name="right" />}
            </button>
            {link && <a className="pill" href={`/api/connect/${r.id}`}>Connect</a>}
          </li>);
      })}</ul>
      {row && <Detail key={row.id} row={row} linked={linked.filter((c) => c.platform === row.id)} most={most} mine={follows.filter((f) => f.platform === row.id)} onClose={() => setOpen('')} />}
    </>
  );
}

function Detail({ row, linked, most, mine, onClose }: { row: Row; linked: Linked[]; most: number; mine: Follow[]; onClose: () => void }) {
  const router = useRouter(), ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const act = async (path: string, body: unknown, method = 'POST') => {
    setBusy(true); setNote('');
    try { const r = await send(path, body, method); setNote(r.message ?? ''); router.refresh(); return true; } catch (e) { setNote((e as Error).message); return false; } finally { setBusy(false); }
  };
  const say = (c: Linked) => ({ updating: `Finding ${row.thing}s. This takes about a minute`, lapsed: 'Google ended this connection', problem: 'The last update did not finish', working: `Updated ${c.when}, ${c.found} new ${row.thing}${c.found === 1 ? '' : 's'}` })[c.state];
  return (
    <dialog ref={ref} className="sheet" aria-label={row.name} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail">
        <header><h2>{row.name}</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {!linked.length && <p>{row.about}</p>}
        {linked.length > 0 && <ul className="accounts">{linked.map((c) => (
          <li key={c.id}><strong>{c.name || 'Your account'}</strong><small>{say(c)}</small>
            {sure === c.id ? <div className="btns"><button className="solid bad" disabled={busy} onClick={async () => { if (await act('/api/connect', { id: c.id }, 'DELETE') && linked.length === 1) onClose(); }}>Disconnect</button><button className="link" onClick={() => setSure('')}>Cancel</button></div>
              : <div className="btns">{c.state === 'lapsed' ? <a className="link" href={`/api/connect/${row.id}`}>Reconnect</a> : c.state !== 'updating' && <button className="link" disabled={busy} onClick={() => act('/api/connect', { id: c.id })}>Update now</button>}<button className="link" onClick={() => setSure(c.id)}>Disconnect</button></div>}
          </li>))}</ul>}
        {row.account && row.ready && linked.length < most && <a className={linked.length ? 'pill' : 'solid'} href={`/api/connect/${row.id}`}>{linked.length ? 'Add another account' : 'Connect'}</a>}
        {row.account && row.ready && <p className="tiny">View only. <a href={`/about#${row.id}`}>What we read and why</a></p>}
        {row.on && <form onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await act('/api/follow', { platform: row.id, value: new FormData(f).get('value') })) f.reset(); }}>
          <input name="value" aria-label={row.field} placeholder={row.field} required autoCapitalize="none" autoCorrect="off" /><button className="pill" disabled={busy}>Add</button></form>}
        {row.id === 'email' && mine.length > 0 && <h3>In your feed</h3>}
        {mine.length > 0 && <ul>{mine.map((f) => <li key={f.handle}><span>{f.label}</span><button className="tap" disabled={busy} onClick={() => act('/api/follow', { platform: row.id, handle: f.handle }, 'DELETE')} aria-label={`Remove ${f.label}`}><Icon name="close" /></button></li>)}</ul>}
        <p className="note" role="status">{note}</p>
      </div>
    </dialog>
  );
}

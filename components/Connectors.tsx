'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';
import { Icon } from './Icons';

type Follow = { platform: string; handle: string; label: string };
type YT = { ready: boolean; state: 'none' | 'updating' | 'working' | 'problem' | 'lapsed'; name: string; found: number; when: string };
type Row = { id: string; name: string; icon: string; on: boolean; about: string; field: string };

/** One plain list. Everything else waits behind a tap. */
export function Connectors({ rows, follows, yt }: { rows: Row[]; follows: Follow[]; yt: YT }) {
  const router = useRouter();
  const [open, setOpen] = useState('');
  useEffect(() => { if (yt.state !== 'updating') return; const t = setInterval(() => router.refresh(), 5000); return () => clearInterval(t); }, [yt.state, router]);
  const status = (r: Row) => {
    const n = follows.filter((f) => f.platform === r.id).length;
    if (r.id === 'youtube') return { none: yt.ready ? 'Use channels you follow' : 'Coming soon', updating: 'Finding videos', working: 'Connected', problem: 'Last update did not finish', lapsed: 'Needs reconnecting' }[yt.state];
    return !r.on ? 'Coming soon' : r.id === 'linkedin' ? 'Save posts by link' : n ? `${n} added` : 'Add creators';
  };
  const row = rows.find((r) => r.id === open);
  return (
    <>
      <ul className="conn">{rows.map((r) => {
        const link = r.id === 'youtube' && yt.ready && (yt.state === 'none' || yt.state === 'lapsed'), dead = r.id === 'youtube' ? !yt.ready && yt.state === 'none' : !r.on;
        return (
          <li key={r.id} data-dead={dead || undefined}>
            <button className="connrow" disabled={dead} onClick={() => setOpen(r.id)} aria-haspopup="dialog">
              <i><Icon name={r.icon} /></i><span><strong>{r.name}</strong><small>{status(r)}</small></span>{!link && !dead && <Icon name="right" />}
            </button>
            {link && <a className="pill" href="/api/connect/youtube">{yt.state === 'lapsed' ? 'Reconnect' : 'Connect'}</a>}
          </li>);
      })}</ul>
      {row && <Detail key={row.id} row={row} yt={yt} mine={follows.filter((f) => f.platform === row.id)} onClose={() => setOpen('')} />}
    </>
  );
}

function Detail({ row, yt, mine, onClose }: { row: Row; yt: YT; mine: Follow[]; onClose: () => void }) {
  const router = useRouter(), ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const isYT = row.id === 'youtube', linked = isYT && yt.state !== 'none';
  const act = async (path: string, body: unknown, method = 'POST') => {
    setBusy(true); setNote('');
    try { const r = await send(path, body, method); setNote(r.message ?? ''); router.refresh(); return true; } catch (e) { setNote((e as Error).message); return false; } finally { setBusy(false); }
  };
  return (
    <dialog ref={ref} className="sheet" aria-label={row.name} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail">
        <header><h2>{row.name}</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {linked ? <p>{yt.state === 'updating' ? 'Finding videos for you. This takes about a minute.' : yt.state === 'lapsed' ? 'Google ended this connection. Reconnect to keep new videos coming.'
          : yt.state === 'problem' ? 'The last update did not finish. Try it again.' : `${yt.name || 'Your account'}. Updated ${yt.when}, ${yt.found} new ${yt.found === 1 ? 'video' : 'videos'}.`}</p> : <p>{row.about}</p>}
        {isYT && (yt.state === 'none' || yt.state === 'lapsed') && yt.ready && <><a className="solid" href="/api/connect/youtube">{yt.state === 'lapsed' ? 'Reconnect' : 'Connect'}</a><p className="tiny">View only. <a href="/about#youtube">What we read and why</a></p></>}
        {row.on && <form onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await act('/api/follow', { platform: row.id, value: new FormData(f).get('value') })) f.reset(); }}>
          <input name="value" aria-label={row.field} placeholder={row.field} required autoCapitalize="none" autoCorrect="off" /><button className="pill" disabled={busy}>Add</button></form>}
        {mine.length > 0 && <ul>{mine.map((f) => <li key={f.handle}><span>{f.label}</span><button className="tap" disabled={busy} onClick={() => act('/api/follow', { platform: row.id, handle: f.handle }, 'DELETE')} aria-label={`Remove ${f.label}`}><Icon name="close" /></button></li>)}</ul>}
        <p className="note" role="status">{note}</p>
        {linked && (sure ? <div className="btns"><button className="solid bad" disabled={busy} onClick={async () => { if (await act('/api/connect/youtube', {}, 'DELETE')) onClose(); }}>Disconnect</button><button className="link" onClick={() => setSure(false)}>Cancel</button></div>
          : <div className="btns">{(yt.state === 'working' || yt.state === 'problem') && <button className="link" disabled={busy} onClick={() => act('/api/connect/youtube', {})}>Update now</button>}<button className="link" onClick={() => setSure(true)}>Disconnect</button></div>)}
      </div>
    </dialog>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';
import { Icon } from './Icons';

type Now = { topics: { id: number; name: string; color: string }[]; shared: boolean; held: boolean; topic: number | null };
/** Who can see a saved item: only the person, or everyone. Also passes the link to another app. */
export function Audience({ id, title, url, onDone, onClose }: { id: number; title: string; url?: string; onDone: (shared: boolean) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState<Now | null>(null), [all, setAll] = useState(true), [topic, setTopic] = useState<number | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  useEffect(() => {
    ref.current?.showModal();
    fetch(`/api/post?id=${id}`).then(async (r) => { const b = await r.json(); if (!r.ok) throw new Error(b.error); setNow(b); setTopic(b.topic); setAll(!b.held); }).catch((e) => setNote(e.message || 'That did not load. Close this and try again.'));
  }, [id]);
  const save = async () => {
    setBusy(true); setNote('');
    try { if (all) await send('/api/post', { id, topic }); else if (now?.shared) await send('/api/post', { id }, 'DELETE'); onDone(all); onClose(); } catch (e) { setNote((e as Error).message); setBusy(false); }
  };
  const pass = async () => { try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url!); setNote('Link copied'); } } catch { /* closed without sharing */ } };
  const choice = (everyone: boolean, name: string, about: string) => (
    <label className="choice"><input type="radio" name="who" checked={all === everyone} onChange={() => setAll(everyone)} disabled={now?.held && everyone} /><span><strong>{name}</strong><small>{about}</small></span></label>);
  return (
    <dialog ref={ref} className="sheet" aria-label="Who can see this" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail audience">
        <header><h2>Who can see this?</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {now && <>
          {choice(false, 'Only me', 'Kept in my Library')}
          {choice(true, 'Everyone', 'Shown with my username to people who follow the topic')}
          {now.held && <p className="tiny">This one was reported and is not shown to others.</p>}
          {all && <><h3>Topic</h3><div className="topics">{now.topics.map((t) => <button key={t.id} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(t.id)} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span></button>)}</div></>}
        </>}
        {!now && !note && <p role="status">Loading</p>}
        <div className="sheetend">
          {note && <p className="note bad" role="alert">{note}</p>}
          {now && <button className="solid" disabled={busy || (all && !topic)} onClick={save}>{busy ? 'Checking' : !all ? 'Keep it private' : !topic ? 'Choose a topic' : now.shared ? 'Save' : 'Share with everyone'}</button>}
          {url && <button className="link" onClick={pass}>Send to another app</button>}
        </div>
      </div>
    </dialog>
  );
}

/** Opened from "Shared by": what someone can do about a thing another person shared. */
export function SharedBy({ id, username, onDone, onClose }: { id: number; username: string; onDone: (note: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const act = async (body: unknown, said: string) => { setBusy(true); try { await send('/api/report', body); onDone(said); onClose(); } catch (e) { setNote((e as Error).message); setBusy(false); } };
  return (
    <dialog ref={ref} className="sheet" aria-label={`Shared by ${username}`} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail">
        <header><h2>Shared by @{username}</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        <div className="signin">
          <button className="pill" disabled={busy} onClick={() => act({ id }, 'Reported. Thank you')}>Report this post</button>
          <button className="pill" disabled={busy} onClick={() => act({ mute: username }, `@${username} is hidden`)}>Hide everything from @{username}</button>
        </div>
        {note && <p className="note bad" role="alert">{note}</p>}
      </div>
    </dialog>
  );
}

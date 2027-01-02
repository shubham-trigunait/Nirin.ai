'use client';
import { useEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';
import { Icon } from './Icons';
import { mark } from './posted';

type Now = { /** Their username, shown before they share for the first time. */ as: string; topics: { id: number; name: string; color: string }[]; shared: boolean; to: 'all' | 'topic' | null; held: boolean; topic: number | null };
type To = 'me' | 'all' | 'topic';
/** Who can see a saved item: only the person, all of Nirin, or the people who follow a topic. Also passes the link to another app. */
export function Audience({ id, title, url, onDone, onClose }: { id: number; title: string; url?: string; onDone: (shared: boolean) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState<Now | null>(null), [to, setTo] = useState<To>('all'), [topic, setTopic] = useState<number | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  useEffect(() => {
    ref.current?.showModal();
    fetch(`/api/post?id=${id}`).then(async (r) => { const b = await r.json(); if (!r.ok) throw new Error(b.error); setNow(b); setTopic(b.topic); setTo(b.held ? 'me' : b.to ?? 'all'); }).catch((e) => setNote(e.message || 'That did not load. Close this and try again.'));
  }, [id]);
  const save = async () => {
    setBusy(true); setNote('');
    try { if (to !== 'me') await send('/api/post', to === 'all' ? { id, to } : { id, topic }); else if (now?.shared) await send('/api/post', { id }, 'DELETE'); mark(id, to !== 'me'); onDone(to !== 'me'); onClose(); } catch (e) { setNote((e as Error).message); setBusy(false); }
  };
  const pass = async () => { try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url!); setNote('Link copied'); } } catch { /* closed without sharing */ } };
  const choice = (what: To, name: string, about: string) => (
    <label className="choice"><input type="radio" name="who" checked={to === what} onChange={() => setTo(what)} disabled={now?.held && what !== 'me'} /><span><strong>{name}</strong><small>{about}</small></span></label>);
  return (
    <dialog ref={ref} className="sheet" aria-label="Who can see this" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail audience">
        <header><h2>Who can see this?</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {now && <>
          {choice('me', 'Only me', 'Kept in my Library')}
          {choice('all', 'All Nirin users', 'In everyone’s feed, whatever topics they follow')}
          {choice('topic', 'People who follow a topic', 'In the feed of those who chose it')}
          {now.held && <p className="tiny">This one was reported and is not shown to others.</p>}
          {to === 'topic' && <><div className="topics">{now.topics.map((t) => <button key={t.id} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(t.id)} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span></button>)}</div></>}
          {to !== 'me' && <p className="tiny">Shared as <strong>@{now.as}</strong>, with your picture, and added to your profile. <a href="/welcome">Change</a></p>}
        </>}
        {!now && !note && <p role="status">Loading</p>}
        <div className="sheetend">
          {note && <p className="note bad" role="alert">{note}</p>}
          {now && <button className="solid" disabled={busy || (to === 'topic' && !topic)} onClick={save}>{busy ? 'Checking' : to === 'me' ? 'Keep it private' : to === 'topic' && !topic ? 'Choose a topic' : now.shared ? 'Save' : to === 'all' ? 'Share with all of Nirin' : 'Share'}</button>}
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

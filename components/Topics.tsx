'use client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useRef, useState } from 'react';
import type { Own } from '@/lib/own';
import { send } from '@/lib/send';
import { Icon } from './Icons';

type T = { id: number; name: string; color: string };
type Pick = { all: T[]; mine: Own[]; setMine: (m: Own[]) => void; on: number[]; onFlip: (ids: number[]) => void; most: number; canAdd: boolean };
/** What the picker needs answered before it goes on: use a shared topic instead, or remove one. */
type Asking = { kind: 'same'; typed: string; topic: { id: number; name: string } } | { kind: 'remove'; topic: Own };

/** Shared topics, the person's own, and a way to add one. Used on the first screen and in Settings. */
export function Picker({ all, mine, setMine, on, onFlip, most, canAdd }: Pick) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [wrong, setWrong] = useState(false), [asking, setAsking] = useState<Asking | null>(null), [typed, setTyped] = useState('');
  const flip = (id: number) => onFlip(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
  const run = async (job: () => Promise<void>) => { setBusy(true); setNote(''); setWrong(false); try { await job(); } catch (e) { setNote((e as Error).message); setWrong(true); } setBusy(false); };
  const add = (name: string, anyway = false) => run(async () => {
    setAsking(null);
    const r = await send('/api/topics', { name, anyway });
    if (r.same) return setAsking({ kind: 'same', typed: name, topic: r.same });
    setMine([...mine, r.topic]); onFlip([...on, r.topic.id]); setTyped(''); setOpen(false);
    setNote(`Added. I am finding the best on ${r.topic.name} now.`);
  });
  const remove = (t: Own) => run(async () => { await send('/api/topics', { id: t.id }, 'DELETE'); setMine(mine.filter((m) => m.id !== t.id)); onFlip(on.filter((x) => x !== t.id)); setAsking(null); });
  const pill = (t: T) => <button key={t.id} type="button" aria-pressed={on.includes(t.id)} onClick={() => flip(t.id)} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span></button>;
  return (
    <>
      <div className="topics">
        {canAdd && !open && mine.length < most && <button type="button" className="add" onClick={() => { setOpen(true); setNote(''); }}><Icon name="plus" /><span>Add your own</span></button>}
        {mine.map((t) => <span key={t.id} className="mine" style={{ '--c': t.color } as React.CSSProperties}>{pill(t)}<button type="button" className="x" onClick={() => setAsking({ kind: 'remove', topic: t })} aria-label={`Remove ${t.name}`}><Icon name="close" /></button></span>)}
        {all.map(pill)}
      </div>
      {open && !asking && (
        <form className="addtopic" onSubmit={(e) => { e.preventDefault(); add(typed); }}>
          <label htmlFor="own-topic">Your topic</label>
          <div><input id="own-topic" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Photography" maxLength={40} required autoFocus autoComplete="off" enterKeyHint="done" disabled={busy} /><button className="solid" disabled={busy || typed.trim().length < 2}>{busy ? 'Checking' : 'Add'}</button></div>
          <p className="tiny">Only you see topics that you add. You can have {most}.</p>
        </form>)}
      {asking?.kind === 'same' && (
        <div className="askrow" role="alert"><p><strong>{asking.topic.name}</strong> may already cover that.</p><div className="btns">
          <button type="button" className="solid" onClick={() => { if (!on.includes(asking.topic.id)) onFlip([...on, asking.topic.id]); setAsking(null); setOpen(false); setTyped(''); }}>Use that</button>
          {asking.topic.name.toLowerCase() !== asking.typed.trim().toLowerCase() && <button type="button" className="link" disabled={busy} onClick={() => add(asking.typed, true)}>Add mine anyway</button>}</div></div>)}
      {asking?.kind === 'remove' && (
        <div className="askrow" role="alert"><p>Remove <strong>{asking.topic.name}</strong> and what was found for it?</p><div className="btns"><button type="button" className="solid bad" disabled={busy} onClick={() => remove(asking.topic)}>Remove</button><button type="button" className="link" onClick={() => setAsking(null)}>Keep it</button></div></div>)}
      <p className={wrong ? 'note bad' : 'note'} role="status">{note}</p>
    </>
  );
}

/** In Settings every change is saved at once. */
export function Topics({ all, own, chosen, most, canAdd }: { all: T[]; own: Own[]; chosen: number[]; most: number; canAdd: boolean }) {
  const router = useRouter(), ids = [...all, ...own].map((t) => t.id);
  const [mine, setMine] = useState(own), [on, setOn] = useState<number[]>(chosen.length ? chosen : ids), [note, setNote] = useState(''), [news, setNews] = useState('');
  const line = useRef(Promise.resolve()); // one save at a time, so that quick taps arrive in order
  const save = async (next: number[]) => {
    if (!next.length) return setNote('Keep at least one topic.');
    const name = [...all, ...mine].find((t) => next.includes(t.id) && !on.includes(t.id))?.name ?? (next.length > on.length ? 'your new topic' : '');
    setOn(next); setNote('');
    line.current = line.current.then(async () => {
      try { await send('/api/me', { topics: next }); setNews(name); setNote(name ? `Added. Your feed now starts with ${name}.` : 'Saved. Your feed shows only these topics.'); router.refresh(); } catch (e) { setNews(''); setNote((e as Error).message); }
    });
  };
  return <><Picker all={all} mine={mine} setMine={setMine} on={on} onFlip={save} most={most} canAdd={canAdd} /><div className="saved" role="status">{note && <><p>{note}</p>{news && <Link className="solid" href="/">See my feed</Link>}</>}</div></>;
}

'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { DAILY } from '@/lib/daily';
import type { Progress } from '@/lib/progress';
import { Icon } from './Icons';
import { minutes, setGoal, things } from './learning';
import { Ring } from './Ring';

/** Today's ring, the week as stacks of tiles, and the daily goal. Seen only by the person. */
export function Today({ p, onClose }: { p: Progress; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), [note, setNote] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const tiles = Math.min(10, p.goal), worth = p.goal / tiles;
  const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  return (
    <dialog ref={ref} className="sheet" aria-label="Today" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail progress">
        <header><h2>Today</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        <div className="today"><div className="big"><Ring done={p.posts} goal={p.goal} size={104} width={8} /><span><strong>{p.posts}</strong><small>of {p.goal}</small></span></div>
          <p>{p.posts ? `You learned ${things(p.posts)} in ${minutes(p.seconds)}.` : 'Read or watch something and the ring starts to fill.'}</p></div>
        <h3>This week</h3>
        <ul className="week">{p.week.map((w) => {
          const on = Math.min(tiles, Math.ceil(w.posts / worth));
          return <li key={w.day} data-now={w.day === p.day || undefined} aria-label={`${day(w.day, { weekday: 'long' })}: ${w.posts}`}>{Array.from({ length: tiles }, (_, k) => <i key={k} data-on={tiles - k <= on || undefined} />)}<span aria-hidden="true">{day(w.day, { weekday: 'short' })}</span></li>;
        })}</ul>
        <div className="goalrow"><h3 id="daily">Daily goal</h3><div className="chips" role="group" aria-labelledby="daily">{DAILY.map((g) => <button key={g} aria-pressed={g === p.goal} onClick={() => { setNote(''); setGoal(g).catch((e) => setNote(e.message)); }}>{g}</button>)}</div></div>
        {note && <p className="note bad" role="alert">{note}</p>}
        {p.posts > 0 && <Link className="link" href={`/learned?day=${p.day}`}>See what I learned</Link>}
        <p className="tiny">Only you can see this. A post counts once you have read it, watched it or saved it.</p>
      </div>
    </dialog>
  );
}

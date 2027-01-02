'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Icon } from './Icons';

export type TopicPill = { id: number; name: string; color: string };
/** What the feed is showing: everything chosen, what people share, or one topic. */
export type View = { shared?: '1'; topic?: number };
export const viewName = (v: View, topics: TopicPill[]) => (v.shared ? 'Shared' : topics.find((t) => t.id === v.topic)?.name ?? 'For you');

export function Views({ now, topics, onPick, onClose }: { now: View; topics: TopicPill[]; onPick: (v: View) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const all = !now.shared && !now.topic;
  const row = (on: boolean, icon: string, name: string, about: string, v: View) => <button aria-pressed={on} onClick={() => onPick(v)}><Icon name={icon} /><span><strong>{name}</strong><small>{about}</small></span>{on && <Icon name="check" />}</button>;
  return (
    <dialog ref={ref} className="sheet" aria-label="Show me" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="detail">
        <header><h2>Show me</h2><button className="tap" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        <div className="views">{row(all, 'star', 'For you', 'The best of all your topics', {})}{row(!!now.shared, 'people', 'Shared by people', 'Posts other Nirin users passed on', { shared: '1' })}</div>
        <h3>Just one topic</h3>
        <div className="topics">{topics.map((t) => <button key={t.id} aria-pressed={now.topic === t.id} onClick={() => onPick({ topic: t.id })} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span></button>)}
          <Link className="add" href="/settings#topics">Change topics</Link></div>
      </div>
    </dialog>
  );
}

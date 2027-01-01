'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { send } from '@/lib/send';
import { Avatar, Icon } from './Icons';

type T = { id: number; name: string; color: string };
export function Topics({ all, chosen, first }: { all: T[]; chosen: number[]; first?: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState<number[]>(first ? [] : chosen.length ? chosen : all.map((t) => t.id));
  const [state, setState] = useState<{ busy?: boolean; note?: string }>({});
  const save = async (topics: number[]) => {
    setState({ busy: true });
    try { await send('/api/me', { topics }); setState({ note: first ? '' : 'Saved. Your feed shows only these topics.' }); if (first) router.replace('/'); router.refresh(); }
    catch (e) { setState({ note: (e as Error).message }); }
  };
  const flip = (id: number) => { const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id]; if (first) setOn(next); else if (next.length) { setOn(next); save(next); } else setState({ note: 'Keep at least one topic.' }); };
  const list = (
    <div className="topics">{all.map((t) => (
      <button key={t.id} aria-pressed={on.includes(t.id)} onClick={() => flip(t.id)} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span>{on.includes(t.id) && <Icon name="check" />}</button>))}</div>
  );
  if (!first) return <>{list}<p className="note" role="status">{state.note}</p></>;
  return (
    <main className="start">
      <Avatar size={88} />
      <h1>What do you want to learn about?</h1>
      <p>Your feed will only show useful things on the topics you pick. You can change them any time.</p>
      {list}
      <p className="note" role="status">{state.note}</p>
      <button className="solid" disabled={!on.length || state.busy} onClick={() => save(on)}>Start my feed</button>
    </main>
  );
}

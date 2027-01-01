'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { GOALS } from '@/lib/persona';
import { send } from '@/lib/send';
import { Icon } from './Icons';

export function Goals({ mine, children }: { mine: Record<string, number[]>; children: Record<string, React.ReactNode> }) {
  const router = useRouter();
  const [goals, setGoals] = useState(mine);
  const [error, setError] = useState('');
  const set = async (id: string, done: number[] | null) => {
    const was = goals, next = { ...goals };
    if (done) next[id] = done; else delete next[id];
    setGoals(next); setError('');
    try { await send('/api/me', { goal: id, done }); router.refresh(); } catch (e) { setGoals(was); setError((e as Error).message); }
  };
  const tracking = GOALS.filter((g) => goals[g.id]), rest = GOALS.filter((g) => !goals[g.id]);
  return (
    <>
      {error && <p className="note bad" role="status">{error}</p>}
      {tracking.map((g) => (
        <section key={g.id} className="goal">
          <div className="goalhead"><h2>{g.label}</h2><span>{goals[g.id].length} of 3 done</span></div>
          {g.steps.map((s, n) => { const on = goals[g.id].includes(n); return (
            <label key={n}><input type="checkbox" checked={on} onChange={() => set(g.id, on ? goals[g.id].filter((x) => x !== n) : [...goals[g.id], n])} /><span>{s}</span></label>); })}
          {children[g.id]}
          <button className="link" onClick={() => set(g.id, null)}>Remove goal</button>
        </section>))}
      {rest.length > 0 && <section><h2>{tracking.length ? 'Add another' : 'Pick a goal'}</h2><div className="opts plain">{rest.map((g) => <button key={g.id} onClick={() => set(g.id, [])}><span>{g.label}</span><Icon name="plus" /></button>)}</div></section>}
    </>
  );
}

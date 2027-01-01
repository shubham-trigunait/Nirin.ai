'use client';
import { useState } from 'react';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { Drop } from './Icons';

/** One question, answered by tapping. There is deliberately no text box. */
export function Ask({ q, onDone, onSkip }: { q: Question; onDone: (label: string, status: string) => void; onSkip?: () => void }) {
  const [picked, setPicked] = useState('');
  const [error, setError] = useState('');
  const pick = async (id: string, label: string) => {
    setPicked(id); setError('');
    try { const r = await send('/api/me', { question: q.id, answer: id }); onDone(label, r.status); } catch (e) { setPicked(''); setError((e as Error).message); }
  };
  return (
    <div className="ask">
      <Drop size={44} />
      <h2>{q.ask}</h2>
      <div className="opts" data-many={q.options.length > 6 || undefined}>
        {q.options.map((x) => <button key={x.id} aria-pressed={picked === x.id} disabled={!!picked} onClick={() => pick(x.id, x.label)}>{x.label}</button>)}
      </div>
      <p className="note" role="status">{error}</p>
      {onSkip && !picked && <button className="link" onClick={onSkip}>Skip this one</button>}
    </div>
  );
}

'use client';
import { useState } from 'react';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { Avatar } from './Icons';

/** One question, answered by tapping any that fit. There is deliberately no text box. Answering moves straight on: the feed itself is the reply. */
export function Ask({ q, onDone, onSkip }: { q: Question; onDone: () => void | Promise<void>; onSkip?: () => void }) {
  const [on, setOn] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const save = async (answer: string[]) => {
    setBusy(true); setError('');
    try { await send('/api/me', { question: q.id, answer }); await onDone(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const tap = (id: string) => { if (q.one) { setOn([id]); save([id]); } else setOn(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]); };
  return (
    <div className="ask">
      <Avatar size={64} />
      <div><h2>{q.ask}</h2>{!q.one && <p>Choose all that fit</p>}</div>
      <div className="opts">
        {q.options.map((x) => <button key={x.id} aria-pressed={on.includes(x.id)} disabled={busy} onClick={() => tap(x.id)}>{x.label}</button>)}
      </div>
      {error && <p className="note" role="alert">{error}</p>}
      <div className="askend">
        {!q.one && <button className="solid" disabled={!on.length || busy} onClick={() => save(on)}>{busy ? 'Saving' : 'Done'}</button>}
        {onSkip && <button className="link" disabled={busy} onClick={onSkip}>Skip</button>}
      </div>
    </div>
  );
}

'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { picks, QUESTIONS, type Answers, type Question } from '@/lib/persona';
import { send } from '@/lib/send';

export function Knows({ answers }: { answers: Answers }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const set = async (question: string, answer: string[] | null) => { try { await send('/api/me', { question, answer }); setNote('Saved'); router.refresh(); } catch (e) { setNote((e as Error).message); } };
  const tap = (q: Question, on: string[], id: string) => { const next = q.one ? [id] : on.includes(id) ? on.filter((x) => x !== id) : [...on, id]; set(q.id, next.length ? next : null); };
  const forget = async () => { try { await send('/api/me', {}, 'DELETE'); location.href = '/'; } catch (e) { setNote((e as Error).message); } };
  const known = QUESTIONS.filter((q) => answers[q.id]);
  return (
    <>
      {known.map((q) => {
        const on = picks(answers, q.id);
        return (
          <details key={q.id} className="know"><summary><span>{q.ask}</span>{q.options.filter((o) => on.includes(o.id)).map((o) => o.label).join(', ')}</summary>
            <div className="chips">{q.options.map((o) => <button key={o.id} aria-pressed={on.includes(o.id)} onClick={() => tap(q, on, o.id)}>{o.label}</button>)}</div>
            <button className="link" onClick={() => set(q.id, null)}>Forget this</button></details>);
      })}
      {!known.length && <p>Nothing yet. I will ask one short question after every ten items in your feed.</p>}
      <p className="note" role="status">{note}</p>
      {sure ? <div className="btns"><button className="solid bad" onClick={forget}>Yes, delete everything</button><button className="link" onClick={() => setSure(false)}>Keep it</button></div>
        : <button className="link" onClick={() => setSure(true)}>Delete my account and data</button>}
    </>
  );
}

'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { QUESTIONS, type Answers } from '@/lib/persona';
import { send } from '@/lib/send';

export function Knows({ answers }: { answers: Answers }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const set = async (question: string, answer: string | null) => { try { await send('/api/me', { question, answer }); setNote('Saved'); router.refresh(); } catch (e) { setNote((e as Error).message); } };
  const forget = async () => { try { await send('/api/me', {}, 'DELETE'); location.href = '/'; } catch (e) { setNote((e as Error).message); } };
  const known = QUESTIONS.filter((q) => answers[q.id]);
  return (
    <>
      {known.map((q) => <label key={q.id} className="know"><span>{q.ask}</span>
        <select value={answers[q.id]} onChange={(e) => set(q.id, e.target.value || null)}>{q.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}<option value="">Forget this</option></select></label>)}
      {!known.length && <p>Nothing yet. I will ask one short question after every ten items in your feed.</p>}
      <p className="note" role="status">{note}</p>
      {sure ? <div className="btns"><button className="solid bad" onClick={forget}>Yes, delete everything</button><button className="link" onClick={() => setSure(false)}>Keep it</button></div>
        : <button className="link" onClick={() => setSure(true)}>Delete everything about me</button>}
    </>
  );
}

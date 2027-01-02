'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Own } from '@/lib/own';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { Ask } from './Ask';
import { Picker } from './Topics';

/** After signing up and the details: topics, then one question, then the feed. */
export function Start({ all, own, most, canAdd, question }: { all: { id: number; name: string; color: string }[]; own: Own[]; most: number; canAdd: boolean; question: Question | null }) {
  const router = useRouter();
  const [mine, setMine] = useState(own), [on, setOn] = useState<number[]>(own.map((t) => t.id));
  const [step, setStep] = useState<'topics' | 'question' | 'open'>('topics'), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const open = () => { setStep('open'); router.replace('/'); router.refresh(); };
  const next = async () => {
    setBusy(true); setNote('');
    try { await send('/api/me', { topics: on }); if (question) setStep('question'); else open(); } catch (e) { setNote((e as Error).message); setBusy(false); }
  };
  if (step === 'open') return <main className="start"><p className="wait" role="status">Opening your feed</p></main>;
  if (step === 'question') return <main className="asking whole"><Ask q={question!} onDone={open} onSkip={open} /></main>;
  return (
    <main className="start first">
      <h1>What do you want to learn about?</h1>
      <p>Pick as many as you like.</p>
      <Picker all={all} mine={mine} setMine={setMine} on={on} onFlip={setOn} most={most} canAdd={canAdd} />
      {note && <p className="note bad" role="alert">{note}</p>}
      <div className="dock">
        <button className="solid" disabled={!on.length || busy} onClick={next}>{busy ? 'Saving' : on.length ? `Next with ${on.length} ${on.length === 1 ? 'topic' : 'topics'}` : 'Pick at least one'}</button>
        <p className="tiny"><Link href="/about#privacy">How we use your data</Link></p>
      </div>
    </main>
  );
}

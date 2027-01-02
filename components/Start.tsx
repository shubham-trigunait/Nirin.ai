'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Own } from '@/lib/own';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { Ask } from './Ask';
import { Avatar } from './Icons';
import { Picker } from './Topics';

/** The first two screens: topics, then one question. Signing up comes later, once there is something to keep. */
export function Start({ all, own, most, canAdd, question, signIn }: { all: { id: number; name: string; color: string }[]; own: Own[]; most: number; canAdd: boolean; question: Question | null; signIn: boolean }) {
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
      <Avatar size={72} />
      <h1>What do you want to learn about?</h1>
      <p>I am Nirin. I find the best videos and articles on your topics and sum each one up in a few lines.</p>
      <Picker all={all} mine={mine} setMine={setMine} on={on} onFlip={setOn} most={most} canAdd={canAdd} />
      {note && <p className="note bad" role="alert">{note}</p>}
      <div className="dock">
        <button className="solid" disabled={!on.length || busy} onClick={next}>{busy ? 'Saving' : 'Next'}</button>
        <p className="tiny">{signIn && <><Link href="/signin">I already have an account</Link> </>}<Link href="/about#privacy">How we use your data</Link></p>
      </div>
    </main>
  );
}

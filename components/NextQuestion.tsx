'use client';
import { useRouter } from 'next/navigation';
import type { Question } from '@/lib/persona';
import { Ask } from './Ask';
export function NextQuestion({ q }: { q: Question }) {
  const router = useRouter();
  return <div className="asking inset"><Ask key={q.id} q={q} onDone={() => router.refresh()} /></div>;
}

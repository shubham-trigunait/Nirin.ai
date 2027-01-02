'use client';
import { useEffect, useSyncExternalStore } from 'react';
import type { Progress } from '@/lib/progress';

/** Today's progress, shared by the top bar and the feed. Kept in memory only. */
let now: Progress | null = null, seen = 0;
const ears = new Set<() => void>();
const tell = (p: Progress | null) => { now = p; ears.forEach((f) => f()); };
/** The date where the person is. */
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function call(body?: object, last = false): Promise<Progress> {
  const mine = ++seen, day = today();
  const res = await (body ? fetch('/api/progress', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, day }), keepalive: last }) : fetch(`/api/progress?day=${day}`));
  const b = await res.json().catch(() => null);
  if (!res.ok) throw new Error(b?.error ?? 'That did not work. Try again in a moment.');
  if (mine === seen) tell(b); // an older reply never replaces a newer one
  return b;
}
const quiet = (body: object, last = false) => { call(body, last).catch(() => { /* progress is a bonus: the feed carries on without it */ }); };
const sent = new Set<number>();
/** A post was read, watched or saved. */
export const learned = (item: number) => { if (!sent.has(item)) { sent.add(item); call({ item }).catch(() => { sent.delete(item); }); } };
export const spent = (seconds: number, last = false) => { if (seconds > 0) quiet({ seconds }, last); };
export const rested = () => { if (now) tell({ ...now, rested: true }); quiet({ rested: true }); };
export const setGoal = (goal: number) => call({ goal });

export function useProgress(load = true): Progress | null {
  const p = useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => now, () => null);
  useEffect(() => {
    if (!load) return;
    const look = () => { if (document.visibilityState === 'visible' && now?.day !== today()) call().catch(() => {}); };
    look(); document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [load]);
  return p;
}
export const minutes = (s: number) => (s < 60 ? 'under a minute' : s < 90 ? '1 minute' : `${Math.round(s / 60)} minutes`);
export const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;

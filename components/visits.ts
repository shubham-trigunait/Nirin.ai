'use client';
import { useEffect } from 'react';

/** How long each post was on screen. Passing by faster than this is scrolling, not skipping. */
const PASSING = 0.8, IDLE = 60_000;
const post = (body: object) => { fetch('/api/seen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => { /* the feed carries on without it */ }); };
export const answerUseful = (id: number, yes: boolean) => post({ useful: { id, yes } });

/** Times one post while it is in view and the app is open. Sent when the person moves on. */
export function useVisit(id: number | null) {
  useEffect(() => {
    if (id === null) return;
    let from = document.visibilityState === 'visible' ? performance.now() : 0, held = 0;
    const pause = () => { if (from) held += Math.min(IDLE * 2, performance.now() - from); from = 0; };
    // Leaving the app says nothing about a post unless it had been read for a while, so a short look is kept for when they return.
    const turn = () => { if (document.visibilityState === 'visible') from ||= performance.now(); else { pause(); if (held >= 3000) { post({ visits: [{ id, stay: held / 1000 }] }); held = 0; sent = true; } } };
    let sent = false;
    document.addEventListener('visibilitychange', turn);
    return () => { document.removeEventListener('visibilitychange', turn); pause(); const s = Math.round(held / 100) / 10; if (s >= PASSING || (sent && s > 0)) post({ visits: [{ id, stay: s }] }); };
  }, [id]);
}

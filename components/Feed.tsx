'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedItem } from '@/lib/types';
import { Slide } from './Slide';

export function Feed({ initial, query, page, saved, filtered }: { initial: FeedItem[]; query: string; page: number; saved: boolean; filtered: boolean }) {
  const [items, setItems] = useState(initial);
  const [active, setActive] = useState(0);
  const [more, setMore] = useState(initial.length === page);
  const [failed, setFailed] = useState(false);
  const offset = useRef(initial.length);
  const busy = useRef(false);
  const box = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; setFailed(false);
    try {
      const res = await fetch(`/api/feed?${query}${query ? '&' : ''}offset=${offset.current}`);
      if (!res.ok) throw new Error();
      const next: FeedItem[] = await res.json();
      offset.current += next.length;
      setItems((old) => { const seen = new Set(old.map((i) => i.id)); return [...old, ...next.filter((i) => !seen.has(i.id))]; });
      setMore(next.length === page);
    } catch { setFailed(true); } finally { busy.current = false; }
  }, [query, page]);

  // The slide that fills most of the screen is the active one, and the only one that plays.
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.n));
    }, { root: box.current, threshold: 0.6 });
    box.current?.querySelectorAll('[data-n]').forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, [items.length]);

  useEffect(() => { if (more && !failed && active >= items.length - 4) load(); }, [active, items.length, more, failed, load]);

  const go = useCallback((by: number) => {
    const el = box.current?.querySelector(`[data-n="${active + by}"]`);
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [active]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [go]);

  if (!items.length) {
    return (
      <main className="empty">
        <h1>{saved ? 'Nothing saved yet' : filtered ? 'Nothing here for these filters' : 'The first collection has not run yet'}</h1>
        <p>{saved ? 'Press Save on anything you want to come back to. It stays on this device.'
          : filtered ? 'Try another type or site.' : 'New content is collected once a day. The site owner can start it now from the manage page.'}</p>
        <Link className="solid" href={saved || filtered ? '/' : '/manage'}>{saved || filtered ? 'Show everything' : 'Go to manage'}</Link>
      </main>
    );
  }
  return (
    <main className="feed" ref={box} tabIndex={-1}>
      {items.map((item, n) => <Slide key={item.id} item={item} n={n} active={n === active} near={Math.abs(n - active) < 3} go={go} last={n === items.length - 1 && !more} />)}
      {failed && <p className="retry">More items did not load. <button onClick={load}>Try again</button></p>}
    </main>
  );
}

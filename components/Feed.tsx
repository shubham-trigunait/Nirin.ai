'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { FORMATS, PLATFORMS, type FeedItem } from '@/lib/types';
import { Ask } from './Ask';
import { Icon } from './Icons';
import { Player, type PlayerHandle, type Sound } from './Player';
import { Shell } from './Shell';
import { Slide } from './Slide';

const EVERY = 10;
type Filters = { format?: string; from?: string };
type Entry = { kind: 'item'; item: FeedItem } | { kind: 'ask'; q: Question; slot: number };

export function Feed({ initial, questions, page, since, name, tagline }: { initial: FeedItem[]; questions: Question[]; page: number; since: string; name: string; tagline: string }) {
  const [items, setItems] = useState(initial);
  const [filters, setFilters] = useState<Filters>({});
  const [active, setActive] = useState(0);
  const [more, setMore] = useState(true);
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState<Sound>('off'), [plain, setPlain] = useState(false);
  const player = useRef<PlayerHandle>(null);
  const hear = useCallback((on: boolean) => player.current?.sound(on), []);
  const [answered, setAnswered] = useState<Record<number, string>>({});
  const [sheet, setSheet] = useState(false);
  const busy = useRef(false), box = useRef<HTMLElement>(null), seen = useRef(new Set<number>()), turn = useRef(0);

  // After every tenth item comes one question, until there are none left to ask.
  const entries: Entry[] = [];
  items.forEach((item, i) => {
    entries.push({ kind: 'item', item });
    const slot = (i + 1) / EVERY - 1;
    if (Number.isInteger(slot) && questions[slot]) entries.push({ kind: 'ask', q: questions[slot], slot });
  });

  const load = useCallback(async (have: FeedItem[], f: Filters, fresh = false) => {
    if (busy.current && !fresh) return;
    const mine = ++turn.current;
    busy.current = true; setFailed(false);
    try {
      const next: FeedItem[] = await send('/api/feed', { have: have.map((i) => i.id), filters: f, since });
      if (mine !== turn.current) return;
      setItems([...have, ...next]); setMore(next.length === page);
    } catch { if (mine === turn.current) setFailed(true); } finally { if (mine === turn.current) busy.current = false; }
  }, [page, since]);

  useEffect(() => {
    const watch = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.n)); }, { root: box.current, threshold: 0.6 });
    box.current?.querySelectorAll('[data-n]').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [entries.length]);

  const now = entries[active];
  useEffect(() => { if (more && !failed && active >= entries.length - 4) load(items, filters); }, [active, entries.length, more, failed, load, items, filters]);
  useEffect(() => {
    if (now?.kind !== 'item' || seen.current.has(now.item.id)) return;
    const id = now.item.id;
    const t = setTimeout(() => { seen.current.add(id); send('/api/seen', { ids: [id] }).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [now]);

  const go = useCallback((by: number) => {
    box.current?.querySelector(`[data-n="${active + by}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [active]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [go]);

  // An answer changes what comes next, so everything after the question is chosen again.
  const learned = (slot: number, label: string) => {
    setAnswered((a) => ({ ...a, [slot]: label }));
    load(items.slice(0, (slot + 1) * EVERY), filters, true);
  };
  const choose = (f: Filters) => { setFilters(f); setItems([]); setActive(0); setMore(true); setSheet(false); box.current?.scrollTo(0, 0); load([], f, true); };
  const filtered = !!(filters.format || filters.from);
  const video = now?.kind === 'item' && now.item.platform === 'youtube' && now.item.embed_id ? now.item : null;
  const dark = now?.kind === 'item' && now.item.format === 'short' && now.item.platform === 'youtube';

  return (
    <Shell at="/" name={name} tagline={tagline} dark={dark} right={<button className="tap" data-on={filtered || undefined} onClick={() => setSheet(true)} aria-label="Filter"><Icon name="tune" /></button>}>
      <main className="feed" ref={box} tabIndex={-1}>
        {entries.map((e, n) => e.kind === 'item'
          ? <Slide key={`i${e.item.id}`} item={e.item} n={n} active={n === active} near={Math.abs(n - active) < 3} sound={n === active ? sound : 'off'} hear={hear} plain={plain} last={n === entries.length - 1 && !more} />
          : (
            <section key={`q${e.q.id}`} className="slide asking" data-n={n} aria-label="A question from Nirin">
              {answered[e.slot]
                ? <div className="ask"><h2>{answered[e.slot] === '-' ? 'No problem.' : 'Got it.'}</h2><p>{answered[e.slot] === '-' ? 'I will ask something else later.' : `“${answered[e.slot]}” now shapes what comes next. You can change it in Settings.`}</p><button className="solid" onClick={() => go(1)}>Keep going</button></div>
                : <Ask q={e.q} onDone={(l) => learned(e.slot, l)} onSkip={() => { setAnswered((a) => ({ ...a, [e.slot]: '-' })); go(1); }} />}
            </section>
          ))}
        {!entries.length && !failed && (more ? <p className="wait" role="status">Finding things for you</p> : (
          <div className="blank"><h2>{filtered ? 'Nothing matches that filter' : 'Nothing new on your topics yet'}</h2><p>{filtered ? 'Try another type or site.' : 'New items arrive every day. You can also add topics in Settings.'}</p>
            {filtered ? <button className="solid" onClick={() => choose({})}>Show everything</button> : <Link className="solid" href="/settings">Open settings</Link>}</div>))}
        {failed && <div className="blank"><p>More items did not load.</p><button className="solid" onClick={() => load(items, filters, true)}>Try again</button></div>}
        {!plain && <Player ref={player} box={box} n={active} item={video} wanted onSound={setSound} onFail={() => setPlain(true)} />}
      </main>
      <div className="steps"><button onClick={() => go(-1)} disabled={active === 0} aria-label="Previous"><Icon name="prev" /></button><button onClick={() => go(1)} disabled={active >= entries.length - 1} aria-label="Next"><Icon name="next" /></button></div>
      {sheet && <FilterSheet now={filters} onPick={choose} onClose={() => setSheet(false)} />}
    </Shell>
  );
}

function FilterSheet({ now, onPick, onClose }: { now: Filters; onPick: (f: Filters) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const group = (key: 'format' | 'from', all: string, map: Record<string, string>) => (
    <div className="chips">{[['', all], ...Object.entries(map)].map(([k, v]) => <button key={k} aria-pressed={(now[key] ?? '') === k} onClick={() => onPick({ ...now, [key]: k || undefined })}>{v}</button>)}</div>
  );
  return (
    <dialog ref={ref} className="sheet" aria-label="Filter" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div><h2>Type</h2>{group('format', 'All types', FORMATS)}<h2>From</h2>{group('from', 'Everywhere', PLATFORMS)}</div>
    </dialog>
  );
}

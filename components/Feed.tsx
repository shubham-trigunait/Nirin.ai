'use client';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Face as Person } from '@/lib/people';
import type { Question } from '@/lib/persona';
import { send } from '@/lib/send';
import { FORMATS, PLATFORMS, type FeedItem } from '@/lib/types';
import type { Own } from '@/lib/own';
import { Ask } from './Ask';
import { Behind, toneOf, type Art } from './Behind';
import { Avatar, Icon } from './Icons';
import { learned as finished, minutes, rested, spent, things, useProgress } from './learning';
import { Player, type PlayerHandle, type Sound } from './Player';
import { Ring } from './Ring';
import { Shell } from './Shell';
import { Slide } from './Slide';
import { answerUseful, useVisit } from './visits';
import { viewName, Views, type TopicPill, type View } from './Views';

const EVERY = 10;
/** One invitation to connect accounts, after this many items. */
const CONNECT_AT = 15, WAIT_DAYS = 7;
const LATER = 'nirin_later';
const later = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(LATER) ?? '{}') ?? {}; } catch { return {}; } };
type Filters = { format?: string; from?: string } & View;
/** Seconds without a touch or a scroll before time stops counting. A playing video counts as being there. */
const AWAY = 60;
/** How long a post must be in view to count: most of its reading time, or for a video about half its length. */
function needed(i: FeedItem, length: number): number {
  if (i.platform === 'youtube') return length ? Math.max(8, Math.min(90, length / 2)) : 30;
  if (i.format === 'podcast') return 45;
  if (i.platform !== 'web' && i.platform !== 'email') return 8;
  return Math.max(5, Math.min(20, [i.title, ...i.bullets].join(' ').split(/\s+/).length / 7));
}
type Entry = { kind: 'item'; item: FeedItem } | { kind: 'ask'; q: Question; slot: number } | { kind: 'connect' } | { kind: 'rest' };

export function Feed({ initial, questions, page, since, face, topics, own, connect, start = 0, person, back, opened }: { initial: FeedItem[]; questions: Question[]; page: number; since: string; face: Person; /** The topics they can switch to. */ topics: TopicPill[]; own: Own[]; connect: boolean; /** On a profile: the post to open at, whose posts they are, and the way back. */ start?: number; person?: string; back?: string; /** The first post was opened from somewhere else: 'library', or another list. */ opened?: string }) {
  const [items, setItems] = useState(initial);
  const [filters, setFilters] = useState<Filters>({});
  const [active, setActive] = useState(start);
  const [more, setMore] = useState(!person);
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState<Sound>('off'), [plain, setPlain] = useState(false);
  const player = useRef<PlayerHandle>(null);
  const [arts, setArts] = useState<Record<number, Art>>({}), onArt = useCallback((id: number, a: Art) => setArts((m) => (m[id] === a ? m : { ...m, [id]: a })), []);
  const hear = useCallback((on: boolean) => player.current?.sound(on), []);
  const [sheet, setSheet] = useState(false), [views, setViews] = useState(false);
  const p = useProgress(false), [stop, setStop] = useState<number | null>(null); // the post after which the place to stop comes
  const [mine, setMine] = useState(own), [news, setNews] = useState<Own | null>(null), [skip, setSkip] = useState<Record<string, boolean>>({});
  useEffect(() => { const l = later(), old = (k: string) => Date.now() - (l[k] ?? 0) < WAIT_DAYS * 86400_000; setSkip({ connect: old('connect') }); }, []);
  const busy = useRef(false), box = useRef<HTMLElement>(null), seen = useRef(new Set<number>()), turn = useRef(0);

  // After every tenth item comes one question, until there are none left to ask.
  const entries: Entry[] = [];
  items.forEach((item, i) => {
    entries.push({ kind: 'item', item });
    if (stop === item.id) entries.push({ kind: 'rest' });
    if (i + 1 === CONNECT_AT && connect && !skip.connect) entries.push({ kind: 'connect' });
    const slot = (i + 1) / EVERY - 1;
    if (Number.isInteger(slot) && questions[slot]) entries.push({ kind: 'ask', q: questions[slot], slot });
  });

  const load = useCallback(async (have: FeedItem[], f: Filters, fresh = false, topic?: number) => {
    if (busy.current && !fresh) return;
    const mine = ++turn.current;
    busy.current = true; setFailed(false);
    try {
      const next: FeedItem[] = await send('/api/feed', { have: have.map((i) => i.id), filters: f, since, topic });
      if (mine !== turn.current) return;
      setItems([...have, ...next]); setMore(topic ? true : next.length === page);
    } catch { if (mine === turn.current) setFailed(true); } finally { if (mine === turn.current) busy.current = false; }
  }, [page, since]);

  // Watched again whenever the slides change, not only when their number does: an answer swaps the posts that follow for as many new ones.
  const lineup = entries.map((e) => (e.kind === 'item' ? e.item.id : e.kind === 'ask' ? e.q.id : e.kind)).join();
  useEffect(() => {
    const watch = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.n)); }, { root: box.current, threshold: 0.6 });
    box.current?.querySelectorAll('[data-n]').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [lineup]);

  // Topics this person just added fill up in the background.
  const finding = mine.filter((t) => t.state === 'finding');
  useEffect(() => {
    if (!finding.length) return;
    const t = setInterval(async () => {
      try {
        const fresh: Own[] = await (await fetch('/api/topics')).json();
        if (!Array.isArray(fresh)) return;
        const ended = fresh.find((f) => f.state !== 'finding' && finding.some((x) => x.id === f.id));
        setMine((m) => m.map((x) => fresh.find((f) => f.id === x.id) ?? x));
        if (ended) { setNews(ended); if (!items.length && ended.state === 'ready') { setNews(null); load([], filters, true); } }
      } catch { /* offline: try again in a moment */ }
    }, 5000);
    return () => clearInterval(t);
  }, [finding.length, items.length, filters, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => { if (start) box.current?.querySelector(`[data-n="${start}"]`)?.scrollIntoView({ behavior: 'instant' }); }, [start]);
  const now = entries[active];
  useEffect(() => { if (more && !failed && active >= entries.length - 4) load(items, filters); }, [active, entries.length, more, failed, load, items, filters]);
  useEffect(() => {
    if (now?.kind !== 'item' || seen.current.has(now.item.id)) return;
    const id = now.item.id;
    const t = setTimeout(() => { seen.current.add(id); send('/api/seen', { ids: [id] }).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [now]);

  useVisit(now?.kind === 'item' ? now.item.id : null);
  // Now and then, after a post was finished, one tap says whether it was useful. At most three times a visit.
  const [asked, setAsked] = useState<number | null>(null), done = useRef({ ids: new Set<number>(), next: 2 + Math.floor(Math.random() * 3), times: 0 });
  const ended = (id: number) => {
    const d = done.current; if (d.ids.has(id)) return;
    d.ids.add(id); if (d.ids.size >= d.next && d.times < 3) { d.times++; d.next = d.ids.size + 7; setAsked(id); }
  };
  const onUseful = useCallback((id: number, yes: boolean | null) => { setAsked(null); if (yes !== null) answerUseful(id, yes); }, []);
  // Time and finished posts. Counts only while the app is on screen and the person is there.
  const showing = useRef<FeedItem | null>(null); showing.current = now?.kind === 'item' ? now.item : null;
  const flat = useRef(plain); flat.current = plain;
  useEffect(() => {
    let touched = Date.now(), held = 0, on = 0, stay = 0, last = Date.now();
    const here = () => { touched = Date.now(); };
    const give = (end = false) => { if (held >= 1) { spent(held, end); held = 0; } };
    const beat = setInterval(() => {
      const t = Date.now(), gap = Math.min(2, (t - last) / 1000); last = t;
      const item = showing.current, film = item?.platform === 'youtube', w = film ? flat.current ? { on: true, length: 0 } : player.current?.watching() ?? { on: false, length: 0 } : null;
      if (document.visibilityState !== 'visible' || (t - touched > AWAY * 1000 && !w?.on)) return;
      held += gap; if (held >= 15) give();
      if (!item) return;
      if (item.id !== on) { on = item.id; stay = 0; }
      if (!w || w.on) stay += gap;
      if (stay >= needed(item, w?.length ?? 0)) { finished(item.id); ended(item.id); }
    }, 1000);
    const hide = () => { if (document.visibilityState === 'hidden') give(true); else last = Date.now(); };
    const signs = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const, feed = box.current;
    signs.forEach((s) => addEventListener(s, here, { passive: true })); feed?.addEventListener('scroll', here, { passive: true }); document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(beat); give(true); signs.forEach((s) => removeEventListener(s, here)); feed?.removeEventListener('scroll', here); document.removeEventListener('visibilitychange', hide); };
  }, []);
  // Reaching the goal puts one place to stop after the post in view, once a day.
  useEffect(() => { if (p && !person && !p.rested && stop === null && p.posts >= p.goal && showing.current) setStop(showing.current.id); }, [p, person, stop, active]);
  useEffect(() => { if (now?.kind === 'rest' && p && !p.rested) rested(); }, [now, p]);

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
  const learned = async (slot: number) => {
    await load(items.slice(0, (slot + 1) * EVERY), filters, true);
    setTimeout(() => go(1), 80);
  };
  const choose = (f: Filters) => { setStop(null); setFilters(f); setItems([]); setActive(0); setMore(true); setSheet(false); box.current?.scrollTo(0, 0); load([], f, true); };
  /** Puts what was found for a new topic right after the item in view. */
  const show = async (t: Own) => {
    setNews(null);
    await load(items.slice(0, entries.slice(0, active + 1).filter((e) => e.kind === 'item').length), {}, true, t.id);
    setFilters({}); setTimeout(() => go(1), 80);
  };
  const notNow = (k: 'connect') => { try { localStorage.setItem(LATER, JSON.stringify({ ...later(), [k]: Date.now() })); } catch { /* private window */ } go(1); };
  const visiting = !!opened && active === 0; // still on the post they opened
  const filtered = !!(filters.format || filters.from);
  const video = now?.kind === 'item' && now.item.platform === 'youtube' && now.item.embed_id ? now.item : null;
  const shown = now?.kind === 'item' ? now.item : null, tone = shown ? toneOf(shown, arts[shown.id]) : 'plain';
  // The phone's own bar above the page takes the same colour.
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', tone === 'film' ? '#0c2135' : '#fdfeff'); }, [tone]);

  return (
    <Shell at="/" face={face} dark={tone === 'film'} glass={tone === 'art'} behind={shown ? <Behind item={shown} art={arts[shown.id]} /> : <div className="behind" />} back={visiting && opened === 'library' ? '/library' : back} title={person && `@${person}`} mid={visiting ? <Link className="switch" href="/">Go to my feed</Link> : !person && <button className="switch" onClick={() => setViews(true)} aria-haspopup="dialog" aria-label={`Showing ${viewName(filters, topics)}. Change`}><span>{viewName(filters, topics)}</span><Icon name="down" /></button>} right={!person && !visiting && <button className="tap" data-on={filtered || undefined} onClick={() => setSheet(true)} aria-label="Filter"><Icon name="tune" /></button>}>
      {!!entries.length && (news || finding.length > 0) && (
        <div className="strip" role="status">
          <span>{news ? (news.state === 'ready' ? `${news.name} is ready` : `Nothing good on ${news.name} yet. I will look again tomorrow.`) : `Finding the best on ${finding[0].name}`}</span>
          {news && (news.state === 'ready' ? <button onClick={() => show(news)}>Show me</button> : <button onClick={() => setNews(null)}>OK</button>)}
        </div>)}
      <main className="feed" ref={box} tabIndex={-1}>
        {entries.map((e, n) => e.kind === 'item'
          ? <Slide key={`i${e.item.id}`} item={e.item} n={n} active={n === active} near={Math.abs(n - active) < 3} sound={n === active ? sound : 'off'} hear={hear} plain={plain} last={n === entries.length - 1 && !more} art={arts[e.item.id]} onArt={onArt} ask={asked === e.item.id} onUseful={onUseful} />
          : e.kind === 'rest' ? (
            <section key="rest" className="slide done" data-n={n} aria-label="Your goal for today">
              <div className="face"><Ring done={1} goal={1} size={132} width={6} /><Avatar size={106} /></div><h2>That is your {p?.goal ?? 10} for today</h2>
              <p>You learned {things(p?.posts ?? 0)} in {minutes(p?.seconds ?? 0)}. This is a good place to stop.</p>
              <Link className="solid" href={`/learned?day=${p?.day ?? ''}`}>See what I learned</Link><button className="link" onClick={() => go(1)}>Keep scrolling</button>
            </section>)
          : e.kind === 'connect' ? (
            <section key="connect" className="slide invite" data-n={n} aria-label="Connect your accounts">
              <Avatar size={96} /><h2>Bring in what you already follow</h2><p>Connect YouTube for new videos from your channels, or Gmail for short summaries of your newsletters. I can only view them.</p>
              <div className="signin"><Link className="solid" href="/connectors">Choose what to connect</Link></div><button className="link" onClick={() => notNow('connect')}>Not now</button>
            </section>)
          : (
            <section key={`q${e.q.id}`} className="slide asking" data-n={n} aria-label="A question from Nirin">
              <Ask q={e.q} onDone={() => learned(e.slot)} onSkip={() => go(1)} />
            </section>
          ))}
        {!entries.length && !failed && finding.length > 0 && !filtered ? <div className="blank finding"><Avatar size={96} /><h2>Finding the best on {finding[0].name}</h2><p role="status">I am reading good sites on it and summing up what is useful. This takes about a minute.</p></div> : !entries.length && !failed && (more ? <p className="wait" role="status">Finding things for you</p> : (
          <div className="blank"><h2>{filtered ? 'Nothing matches that filter' : filters.shared ? 'Nothing shared yet' : filters.topic ? `Nothing new on ${viewName(filters, topics)}` : 'Nothing good on your topics yet'}</h2><p>{filtered ? 'Try another type or site.' : filters.shared ? 'When other people share a post, it appears here.' : filters.topic ? 'I look for more three times a day.' : 'I look again every morning. Until then, add another topic in Settings.'}</p>
            {filtered || filters.shared || filters.topic ? <button className="solid" onClick={() => choose({})}>Show everything</button> : <Link className="solid" href="/settings">Open settings</Link>}</div>))}
        {failed && <div className="blank"><p>More items did not load.</p><button className="solid" onClick={() => load(items, filters, true)}>Try again</button></div>}
        {!plain && <Player ref={player} box={box} n={active} item={video} wanted onSound={setSound} onFail={() => setPlain(true)} />}
      </main>
      <div className="steps"><button onClick={() => go(-1)} disabled={active === 0} aria-label="Previous"><Icon name="prev" /></button><button onClick={() => go(1)} disabled={active >= entries.length - 1} aria-label="Next"><Icon name="next" /></button></div>
      {views && <Views now={filters} topics={topics} onPick={(v) => { setViews(false); choose({ format: filters.format, from: filters.from, ...v }); }} onClose={() => setViews(false)} />}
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

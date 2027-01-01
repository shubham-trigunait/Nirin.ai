'use client';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';
import { PLATFORMS, type FeedItem } from '@/lib/types';
import { Icon } from './Icons';

const YT = 'https://www.youtube-nocookie.com';
function embedUrl(i: FeedItem, auto: boolean): string | null {
  const id = encodeURIComponent(i.embed_id ?? '');
  if (!id) return null;
  switch (i.platform) {
    case 'youtube': return `${YT}/embed/${id}?playsinline=1&rel=0&enablejsapi=1${auto ? '&autoplay=1&mute=1' : ''}${i.format === 'short' ? `&loop=1&playlist=${id}` : ''}`;
    case 'instagram': return `https://www.instagram.com/p/${id}/embed/`;
    case 'x': return `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`;
    case 'linkedin': return `https://www.linkedin.com/embed/feed/update/${i.embed_id}`;
    default: return null;
  }
}
export function ago(iso: string) {
  const d = Math.floor((Date.now() - +new Date(iso)) / 86400_000);
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const site = (i: FeedItem) => (i.platform === 'web' ? new URL(i.url).hostname.replace(/^www\./, '') : PLATFORMS[i.platform]);

type Props = { item: FeedItem; n: number; active: boolean; near: boolean; muted: boolean; setMuted: (m: boolean) => void; go: (by: number) => void; last: boolean };
export const Slide = memo(function Slide({ item, n, active, near, muted, setMuted, last }: Props) {
  const [vote, setVote] = useState(item.vote);
  const [saved, setSaved] = useState(item.saved);
  const [note, setNote] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t); } }, [note]);

  const react = async (next: { vote: number; saved: boolean }, undo: () => void) => { try { await send('/api/react', { id: item.id, ...next }); } catch (e) { undo(); setNote((e as Error).message); } };
  const cast = (v: number) => { const was = vote, now = was === v ? 0 : v; setVote(now); if (now) setNote(now > 0 ? 'More like this' : 'Less like this'); react({ vote: now, saved }, () => setVote(was)); };
  const keep = () => { const was = saved; setSaved(!was); setNote(was ? 'Removed from Library' : 'Saved to Library'); react({ vote, saved: !was }, () => setSaved(was)); };
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: item.title, url: item.url }); else { await navigator.clipboard.writeText(item.url); setNote('Link copied'); } } catch { /* closed without sharing */ }
  };

  const yt = item.platform === 'youtube', short = yt && item.format === 'short';
  const src = embedUrl(item, short);
  const reads = item.platform === 'web' || (yt && !short) || !src;
  const say = (func: string) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), YT);
  useEffect(() => { if (short && active) say(muted ? 'mute' : 'unMute'); }, [muted, active, short]);

  return (
    <article className="slide" data-n={n} data-kind={short ? 'reel' : reads ? 'read' : 'card'} style={{ '--c': item.color ?? '#9FC9C6' } as React.CSSProperties} aria-label={item.title}>
      {reads ? <Reading item={item} src={src} active={active} near={near} /> : (
        <div className="stage">
          <div className={short ? 'tall' : 'card'}>
            {short && near && item.thumb && <img src={item.thumb} alt="" />}
            {active && <iframe ref={frame} src={src!} title={item.title} onLoad={() => { if (short && !muted) setTimeout(() => say('unMute'), 700); }} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
          </div>
        </div>
      )}
      <footer className="foot">
        {!reads && short && <h2>{item.title}</h2>}
        <p className="owner">{item.creator_url ? <a href={item.creator_url} target="_blank" rel="noopener">{item.creator}</a> : <strong>{item.creator}</strong>}
          <span role="status" suppressHydrationWarning>{note || (last ? 'You are all caught up' : `${site(item)}, ${ago(item.published_at)}`)}</span></p>
        <div className="acts">
          <a className="open" href={item.url} target="_blank" rel="noopener"><Icon name="open" />{item.format === 'article' ? 'Full article' : item.format === 'podcast' ? 'Full episode' : site(item)}</a>
          {short && <button onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}><Icon name={muted ? 'muted' : 'sound'} /></button>}
          <button onClick={() => cast(1)} aria-pressed={vote === 1} aria-label="More like this"><Icon name="up" fill={vote === 1} /></button>
          <button onClick={() => cast(-1)} aria-pressed={vote === -1} aria-label="Less like this"><Icon name="up" flip fill={vote === -1} /></button>
          <button onClick={keep} aria-pressed={saved} aria-label="Save"><Icon name="library" fill={saved} /></button>
          <button onClick={share} aria-label="Share"><Icon name="share" /></button>
        </div>
      </footer>
    </article>
  );
}, (a, b) => a.item === b.item && a.n === b.n && a.active === b.active && a.near === b.near && a.last === b.last && a.muted === b.muted);

/** An article, episode or long video as one screen: headline and points, shrunk step by step until all of it fits. */
function Reading({ item, src, active, near }: { item: FeedItem; src: string | null; active: boolean; near: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  const [play, setPlay] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => { if (!active) setPlay(false); }, [active]);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const measure = () => { for (let f = 0; f <= 4; f++) { el.dataset.fit = String(f); if (el.scrollHeight <= el.clientHeight + 1 || f === 4) { setFit(f); break; } } };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(el);
    document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [item, near, broken]);
  const video = item.platform === 'youtube';
  return (
    <div className="reading" ref={box} data-fit={fit}>
      {video ? (
        <div className="wide">{play ? <iframe src={`${src}&autoplay=1`} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : <button onClick={() => setPlay(true)} aria-label={`Play ${item.title}`}>{item.thumb && near && <img src={item.thumb} alt="" />}<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" /><path d="M19 14.5v19l15-9.5z" /></svg></button>}</div>
      ) : item.thumb && near && !broken && <img className="pic" src={item.thumb} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}
      <h2>{item.title}</h2>
      {item.bullets.length > 0 && <ul>{item.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
      {!item.summarised && item.bullets.length > 0 && <p className="tiny">From the introduction. Full summary not ready yet.</p>}
      {item.format === 'podcast' && item.embed_id && active && <audio controls preload="none" src={item.embed_id} />}
    </div>
  );
}

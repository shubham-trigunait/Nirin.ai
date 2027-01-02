'use client';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ago } from '@/lib/ago';
import { send } from '@/lib/send';
import { PLATFORMS, type FeedItem } from '@/lib/types';
import { Icon } from './Icons';
import type { Sound } from './Player';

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
const inGmail = (i: FeedItem) => i.url.startsWith('https://mail.google.com/');
const site = (i: FeedItem) => (i.platform === 'web' ? new URL(i.url).hostname.replace(/^www\./, '') : PLATFORMS[i.platform]);

type Props = { item: FeedItem; n: number; active: boolean; near: boolean; sound: Sound; hear: (on: boolean) => void; plain: boolean; last: boolean };
export const Slide = memo(function Slide({ item, n, active, near, sound, hear, plain, last }: Props) {
  const [vote, setVote] = useState(item.vote);
  const [saved, setSaved] = useState(item.saved);
  const [note, setNote] = useState('');
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t); } }, [note]);

  const react = async (next: { vote: number; saved: boolean }, undo: () => void) => { try { await send('/api/react', { id: item.id, ...next }); } catch (e) { undo(); setNote((e as Error).message); } };
  const cast = (v: number) => { const was = vote, now = was === v ? 0 : v; setVote(now); if (now) setNote(now > 0 ? 'More like this' : 'Less like this'); react({ vote: now, saved }, () => setVote(was)); };
  const keep = () => { const was = saved; setSaved(!was); setNote(was ? 'Removed from Library' : 'Saved to Library'); react({ vote, saved: !was }, () => setSaved(was)); };
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: item.title, url: item.url }); else { await navigator.clipboard.writeText(item.url); setNote('Link copied'); } } catch { /* closed without sharing */ }
  };

  const yt = item.platform === 'youtube', short = yt && item.format === 'short';
  const src = embedUrl(item, yt);
  const reads = item.platform === 'web' || (yt && !short) || !src;

  return (
    <article className="slide" data-n={n} data-kind={short ? 'reel' : reads ? 'read' : 'card'} style={{ '--c': item.color ?? '#D9C5EE' } as React.CSSProperties} aria-label={item.title}>
      {reads ? <Reading item={item} src={src} active={active} near={near} plain={plain} /> : (
        <div className="stage">
          <div className={short ? 'tall' : 'card'} data-slot={short || undefined}>
            {short && near && item.thumb && <img src={item.thumb} alt="" />}
            {active && (!yt || plain) && <iframe src={src!} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
          </div>
        </div>
      )}
      <footer className="foot">
        {!reads && short && <h2>{item.title}</h2>}
        <p className="owner">{item.creator_url ? <a href={item.creator_url} target="_blank" rel="noopener">{item.creator}</a> : <strong>{item.creator}</strong>}
          <span role="status" suppressHydrationWarning>{note || (yt && sound === 'blocked' ? 'Tap the video for sound' : last ? 'You are all caught up' : `${site(item)}, ${ago(item.published_at)}`)}</span></p>
        <div className="acts">
          <a className="open" href={item.url} target="_blank" rel="noopener"><Icon name="open" />{inGmail(item) ? 'Open in Gmail' : item.format === 'article' ? 'Full article' : item.format === 'podcast' ? 'Full episode' : site(item)}</a>
          {yt && !plain && <button onClick={() => hear(sound !== 'on')} aria-label={sound === 'on' ? 'Turn sound off' : 'Turn sound on'}><Icon name={sound === 'on' ? 'sound' : 'muted'} /></button>}
          <button onClick={() => cast(1)} aria-pressed={vote === 1} aria-label="More like this"><Icon name="up" fill={vote === 1} /></button>
          <button onClick={() => cast(-1)} aria-pressed={vote === -1} aria-label="Less like this"><Icon name="up" flip fill={vote === -1} /></button>
          <button onClick={keep} aria-pressed={saved} aria-label="Save"><Icon name="library" fill={saved} /></button>
          {!inGmail(item) && <button onClick={share} aria-label="Share"><Icon name="share" /></button>}
        </div>
      </footer>
    </article>
  );
}, (a, b) => a.item === b.item && a.n === b.n && a.active === b.active && a.near === b.near && a.last === b.last && a.sound === b.sound && a.plain === b.plain);

/** An article, episode or long video as one screen: headline and points, shrunk step by step until all of it fits. */
function Reading({ item, src, active, near, plain }: { item: FeedItem; src: string | null; active: boolean; near: boolean; plain: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  const [broken, setBroken] = useState(false);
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
        <div className="wide" data-slot>{item.thumb && near && <img src={item.thumb} alt="" />}
          {plain && active && <iframe src={src!} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}</div>
      ) : item.thumb && near && !broken && <img className="pic" src={item.thumb} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}
      <h2>{item.title}</h2>
      {item.bullets.length > 0 && <ul>{item.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
      {!item.summarised && item.bullets.length > 0 && <p className="tiny">{item.excerpt ? 'From the introduction. ' : ''}Full summary not ready yet.</p>}
      {item.format === 'podcast' && item.embed_id && active && <audio controls preload="none" src={item.embed_id} />}
    </div>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { FORMATS, PLATFORMS, type FeedItem } from '@/lib/types';

const ACTION = { youtube: 'Watch on YouTube', instagram: 'Open in Instagram', x: 'Open on X', linkedin: 'Open on LinkedIn', web: 'Read the original' } as const;

function embedUrl(i: FeedItem, play: boolean): string | null {
  const id = encodeURIComponent(i.embed_id ?? '');
  if (!id) return null;
  switch (i.platform) {
    case 'youtube': return `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0${play ? '&autoplay=1' : ''}`;
    case 'instagram': return `https://www.instagram.com/p/${id}/embed/`;
    case 'x': return `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`;
    case 'linkedin': return `https://www.linkedin.com/embed/feed/update/${i.embed_id}`;
    default: return null;
  }
}

function ago(iso: string) {
  const d = Math.floor((Date.now() - +new Date(iso)) / 86400_000);
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function Slide({ item, n, active, near, go, last }: { item: FeedItem; n: number; active: boolean; near: boolean; go: (by: number) => void; last: boolean }) {
  const [vote, setVote] = useState(item.vote);
  const [saved, setSaved] = useState(item.saved);
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { if (!active) setPlaying(false); }, [active]);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 2500); return () => clearTimeout(t); } }, [note]);

  const send = async (next: { vote: number; saved: boolean }, undo: () => void) => {
    try {
      const res = await fetch('/api/react', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, ...next }) });
      if (!res.ok) throw new Error();
    } catch { undo(); setNote('That did not save. Check your connection and try again.'); }
  };
  const cast = (v: number) => { const was = vote, now = was === v ? 0 : v; setVote(now); send({ vote: now, saved }, () => setVote(was)); };
  const keep = () => { const was = saved; setSaved(!was); send({ vote, saved: !was }, () => setSaved(was)); };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: item.title, url: item.url });
      else { await navigator.clipboard.writeText(item.url); setNote('Link copied'); }
    } catch { /* closed without sharing */ }
  };

  const isYouTube = item.platform === 'youtube';
  const src = embedUrl(item, playing);
  const text = !src; // articles and podcasts have no player, so their headline fills the space
  const shape = item.format === 'short' ? 'tall' : isYouTube ? 'wide' : 'card';

  return (
    <article className="slide" data-n={n} data-text={text} style={{ '--c': item.color } as React.CSSProperties} aria-label={item.title}>
      <div className="stage">
        {text ? (
          <div className="poster">
            {item.thumb && near && <img src={item.thumb} alt="" referrerPolicy="no-referrer" onError={(e) => e.currentTarget.remove()} />}
            <h2><a href={item.url} target="_blank" rel="noopener">{item.title}</a></h2>
            {item.excerpt && <p>{item.excerpt}</p>}
            {item.format === 'podcast' && item.embed_id && active && <audio controls preload="none" src={item.embed_id} />}
          </div>
        ) : (
          <div className={`media ${shape}`}>
            {isYouTube && !playing ? (
              <button className="play" onClick={() => setPlaying(true)} aria-label={`Play ${item.title}`}>
                {item.thumb && near && <img src={item.thumb} alt="" />}
                <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" /><path d="M19 14.5v19l15-9.5z" /></svg>
              </button>
            ) : active && <iframe src={src!} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
          </div>
        )}
      </div>
      <div className="info">
        {!text && <h2>{item.title}</h2>}
        <p className="owner">
          By {item.creator_url ? <a href={item.creator_url} target="_blank" rel="noopener">{item.creator}</a> : <strong>{item.creator}</strong>}
          <span>{FORMATS[item.format]} from {item.platform === 'web' ? new URL(item.url).hostname.replace(/^www\./, '') : PLATFORMS[item.platform]}, <time dateTime={item.published_at} suppressHydrationWarning>{ago(item.published_at)}</time></span>
        </p>
        {item.reason && <p className="why">{item.reason}</p>}
        <div className="acts">
          <a className="solid" href={item.url} target="_blank" rel="noopener">{item.format === 'podcast' ? 'Open the episode' : ACTION[item.platform]}</a>
          <button onClick={keep} aria-pressed={saved} aria-label="Save" title="Save"><svg viewBox="0 0 24 24" aria-hidden="true" style={saved ? { fill: 'currentColor' } : undefined}><path d="M6 3h12v18l-6-5-6 5z" /></svg></button>
          <button onClick={() => cast(1)} aria-pressed={vote === 1} aria-label="Useful" title="Useful"><Thumb /></button>
          <button onClick={() => cast(-1)} aria-pressed={vote === -1} aria-label="Not useful" title="Not useful"><Thumb down /></button>
          <button onClick={share} aria-label="Share" title="Share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v8h14v-8" /></svg></button>
        </div>
        <p className="note" role="status">{note || (last ? 'That is everything for now. New items arrive daily.' : '')}</p>
      </div>
      <div className="steps">
        <button onClick={() => go(-1)} disabled={n === 0} aria-label="Previous"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7" /></svg></button>
        <button onClick={() => go(1)} disabled={last} aria-label="Next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg></button>
      </div>
    </article>
  );
}
const Thumb = ({ down }: { down?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={down ? { transform: 'rotate(180deg)' } : undefined}><path d="M7 11v9H3v-9zm0 0l4-8c1.7 0 2.7 1.2 2.4 2.9L12.8 9H19c1.3 0 2.2 1.2 1.9 2.4l-1.7 7A2 2 0 0117.300 20H7" /></svg>
);

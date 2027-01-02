'use client';
import Link from 'next/link';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ago } from '@/lib/ago';
import { send } from '@/lib/send';
import { PLATFORMS, type FeedItem } from '@/lib/types';
import { Audience, SharedBy } from './Audience';
import { Behind, toneOf, type Art } from './Behind';
import { Face } from './Face';
import { Icon } from './Icons';
import { learned } from './learning';
import { changed, isPosted, mark } from './posted';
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

type Props = { item: FeedItem; n: number; active: boolean; near: boolean; sound: Sound; hear: (on: boolean) => void; plain: boolean; last: boolean; art?: Art; onArt: (id: number, a: Art) => void; /** Ask whether this post was useful. */ ask: boolean; onUseful: (id: number, yes: boolean | null) => void };
export const Slide = memo(function Slide({ item, n, active, near, sound, hear, plain, last, art, onArt, ask, onUseful }: Props) {
  const [vote, setVote] = useState(item.vote);
  const [saved, setSaved] = useState(item.saved);
  const [note, setNote] = useState(''), [sheet, setSheet] = useState<'audience' | 'by' | ''>(''), [posted, setPosted] = useState(() => isPosted(item.id, item.posted));
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t); } }, [note]);

  const react = async (next: { vote: number; saved: boolean }, undo: () => void) => { try { await send('/api/react', { id: item.id, ...next }); } catch (e) { undo(); setNote((e as Error).message); } };
  const cast = (v: number) => { const was = vote, now = was === v ? 0 : v; setVote(now); if (now) setNote(now > 0 ? 'More like this' : 'Less like this'); react({ vote: now, saved }, () => setVote(was)); };
  const keep = () => { const was = saved; setSaved(!was); setNote(was ? 'Removed from Library' : 'Saved. Only you can see it'); if (was) { setPosted(false); mark(item.id, false); } else { changed(); learned(item.id); } react({ vote, saved: !was }, () => setSaved(was)); };
  const by = item.shared_by;

  const yt = item.platform === 'youtube', short = yt && item.format === 'short';
  const src = embedUrl(item, yt);
  const reads = item.platform === 'web' || (yt && !short) || !src;

  return (
    <article className="slide" data-n={n} data-kind={short ? 'reel' : reads ? 'read' : 'card'} data-tone={toneOf(item, art)} style={{ '--c': item.color ?? '#BFE0F6' } as React.CSSProperties} aria-label={item.title}>
      {near && <Behind item={item} art={art} onArt={onArt} />}
      {reads ? <Reading item={item} src={src} active={active} near={near} plain={plain} /> : (
        <div className="stage">
          <div className={short ? 'tall' : 'card'} data-slot={short || undefined}>
            {short && near && item.thumb && <img src={item.thumb} alt="" />}
            {active && (!yt || plain) && <iframe src={src!} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
          </div>
        </div>
      )}
      <footer className="foot">
        {by && (<div className="by"><Link href={`/u/${by.username}`}><Face photo={by.photo} size={22} /><span>{by.mine ? 'Shared by you' : <>Shared by <strong>@{by.username}</strong>{by.more > 0 && ` and ${by.more} ${by.more === 1 ? 'other' : 'others'}`}</>}</span></Link>{!by.mine && <button onClick={() => setSheet('by')} aria-haspopup="dialog" aria-label={`Report this or hide @${by.username}`}><Icon name="more" /></button>}</div>)}
        {!short && <p className="owner">{item.creator_url ? <a href={item.creator_url} target="_blank" rel="noopener">{item.creator}</a> : <strong>{item.creator}</strong>}
          <span role="status" suppressHydrationWarning>{note || (yt && sound === 'blocked' ? 'Tap the video for sound' : last ? 'You are all caught up' : `${site(item)}, ${ago(item.published_at)}`)}</span></p>}
        {ask && <Useful onPick={(yes) => { onUseful(item.id, yes); if (yes !== null) setNote(yes ? 'Thanks. More like this' : 'Thanks. Less like this'); }} />}
        <div className="acts" hidden={ask}>
          {short ? <a className="open named" href={item.url} target="_blank" rel="noopener" aria-label={`${item.title}, by ${item.creator}. Open on YouTube`}><strong>{item.title}</strong><small role="status">{note || (sound === 'blocked' ? 'Tap the video for sound' : last ? 'You are all caught up' : item.creator)}</small></a> : <a className="open" href={item.url} target="_blank" rel="noopener"><Icon name="open" />{inGmail(item) ? 'Open in Gmail' : item.format === 'article' ? 'Full article' : item.format === 'podcast' ? 'Full episode' : site(item)}</a>}
          {yt && !plain && <button onClick={() => hear(sound !== 'on')} aria-label={sound === 'on' ? 'Turn sound off' : 'Turn sound on'}><Icon name={sound === 'on' ? 'sound' : 'muted'} /></button>}
          <button onClick={() => cast(1)} aria-pressed={vote === 1} aria-label="More like this"><Icon name="up" fill={vote === 1} /></button>
          <button onClick={() => cast(-1)} aria-pressed={vote === -1} aria-label="Less like this"><Icon name="up" flip fill={vote === -1} /></button>
          <button onClick={keep} aria-pressed={saved} aria-label="Save"><Icon name="library" fill={saved} /></button>
          {!inGmail(item) && <button onClick={() => setSheet('audience')} aria-pressed={posted} aria-haspopup="dialog" aria-label={posted ? 'Shared. Change who can see it' : 'Share'}><Icon name={posted ? 'check' : 'share'} /></button>}
        </div>
      </footer>
      {sheet === 'audience' && <Audience id={item.id} title={item.title} url={item.url} onDone={(s) => { setPosted(s); if (s) { setSaved(true); learned(item.id); } setNote(s ? 'Shared' : 'Only you can see it'); }} onClose={() => setSheet('')} />}
      {sheet === 'by' && by && <SharedBy id={item.id} username={by.username} onDone={setNote} onClose={() => setSheet('')} />}
    </article>
  );
}, (a, b) => a.item === b.item && a.n === b.n && a.active === b.active && a.near === b.near && a.last === b.last && a.sound === b.sound && a.plain === b.plain && a.art === b.art && a.ask === b.ask);

/** Takes the place of the buttons for a moment, at the same height, so nothing moves. Early taps were meant for the buttons, so they are ignored. */
function Useful({ onPick }: { onPick: (yes: boolean | null) => void }) {
  const since = useRef(0), pick = useRef(onPick); pick.current = onPick;
  useEffect(() => { since.current = performance.now(); const t = setTimeout(() => pick.current(null), 9000); return () => clearTimeout(t); }, []);
  const tap = (yes: boolean | null) => { if (performance.now() - since.current > 600) onPick(yes); };
  return <div className="acts useful" role="group" aria-label="Was this useful?"><strong>Was this useful?</strong><button onClick={() => tap(true)}>Yes</button><button onClick={() => tap(false)}>No</button><button className="x" onClick={() => tap(null)} aria-label="Close"><Icon name="close" /></button></div>;
}

/** An article, episode or long video as one screen: headline and points, shrunk step by step until all of it fits. */
function Reading({ item, src, active, near, plain }: { item: FeedItem; src: string | null; active: boolean; near: boolean; plain: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const measure = () => { for (let f = 0; f <= 4; f++) { el.dataset.fit = String(f); if (el.scrollHeight <= el.clientHeight + 1 || f === 4) { setFit(f); break; } } };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(el);
    document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [item, near]);
  const video = item.platform === 'youtube';
  return (
    <div className="reading" ref={box} data-fit={fit}>
      {video ? (
        <div className="wide" data-slot>{item.thumb && near && <img src={item.thumb} alt="" />}
          {plain && active && <iframe src={src!} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}</div>
      ) : null}
      <div className="said">
        <h2>{item.title}</h2>
        {item.bullets.length > 0 && <ul>{item.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
        {!item.summarised && item.bullets.length > 0 && <p className="tiny">{item.excerpt ? 'From the introduction. ' : ''}Full summary not ready yet.</p>}
        {item.format === 'podcast' && item.embed_id && active && <audio controls preload="none" src={item.embed_id} />}
      </div>
    </div>
  );
}

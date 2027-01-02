'use client';
import { useEffect, useRef } from 'react';
import type { FeedItem } from '@/lib/types';

/** How a picture can be used: 'sharp' fills the screen, 'soft' is too small for that and is blurred, 'none' did not load. */
export type Art = 'sharp' | 'soft' | 'none';
export type Tone = 'film' | 'art' | 'plain';
/** What fills the screen behind a post: a video's own picture, blurred and darkened, an article's picture, or the topic's colour. */
export const toneOf = (i: FeedItem, art?: Art): Tone => (i.platform === 'youtube' ? 'film' : i.platform === 'web' && i.thumb && art !== 'none' ? 'art' : 'plain');

/**
 * Fills the whole screen behind the post and the top bar. It is drawn twice, in the slide and behind the bar, in the same place, so the two meet without a line.
 * It is always beneath the YouTube player: nothing may cover that.
 */
export function Behind({ item, art, onArt }: { item: FeedItem; art?: Art; onArt?: (id: number, a: Art) => void }) {
  const img = useRef<HTMLImageElement>(null), tone = toneOf(item, art);
  const judge = () => { const el = img.current; if (el && tone === 'art') onArt?.(item.id, !el.naturalWidth ? 'none' : el.naturalWidth < 560 ? 'soft' : 'sharp'); };
  useEffect(() => { if (img.current?.complete) judge(); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps -- it may have loaded before this ran
  // Blurred, the smallest version looks the same and costs a phone far less.
  const src = tone === 'film' ? item.thumb?.replace(/\/(maxres|sd|hq)default\./, '/mqdefault.') : item.thumb;
  return (
    <div className="behind" data-tone={tone} data-soft={art === 'soft' || undefined} aria-hidden style={{ '--c': item.color ?? '#BFE0F6' } as React.CSSProperties}>
      {tone !== 'plain' && src && <img ref={img} src={src} alt="" referrerPolicy="no-referrer" onLoad={judge} onError={() => tone === 'art' && onArt?.(item.id, 'none')} />}
    </div>
  );
}

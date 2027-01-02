'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { FeedItem } from '@/lib/types';

type YTPlayer = { loadVideoById(o: { videoId: string }): void; playVideo(): void; pauseVideo(): void; seekTo(s: number, ahead: boolean): void; mute(): void; unMute(): void; isMuted(): boolean; getPlayerState(): number; getDuration(): number; destroy(): void };
const ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3;

let api: Promise<any> | undefined;
/** YouTube's own player script, fetched the first time a video is reached. */
const loadApi = () => (api ??= new Promise((ok, no) => {
  const w = window as any;
  if (w.YT?.Player) return ok(w.YT);
  w.onYouTubeIframeAPIReady = () => ok(w.YT);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.append(s);
  setTimeout(no, 12_000);
}));

export type Sound = 'on' | 'off' | 'blocked';
export type PlayerHandle = { sound(on: boolean): void; /** Whether the video is playing now, and how long it is. */ watching(): { on: boolean; length: number } };
type Props = { box: React.RefObject<HTMLElement | null>; n: number; item: FeedItem | null; wanted: boolean; onSound: (s: Sound) => void; onFail: () => void };

/**
 * One YouTube player for the whole feed. It is laid over the space each video slide leaves for it and given the next video.
 * Phones allow sound per player, not per site, so a new player for each slide would fall silent at every swipe.
 * Browsers refuse sound before the first tap. Then the video plays silently and sound starts as soon as they allow it.
 */
export const Player = forwardRef<PlayerHandle, Props>(function Player({ box, n, item, wanted, onSound, onFail }, handle) {
  const shell = useRef<HTMLDivElement>(null), player = useRef<YTPlayer | null>(null), making = useRef(false);
  const now = useRef({ id: '', short: false, played: false, want: wanted, trying: false, tried: false, tapped: false, sound: 'off' as Sound });
  const id = item?.embed_id ?? '', short = item?.format === 'short';
  const tell = useRef(onSound); tell.current = onSound;
  const report = (s: Sound) => { if (now.current.sound !== s) { now.current.sound = s; tell.current(s); } };

  const silent = () => { const p = player.current; if (!p) return; p.mute(); p.playVideo(); report(now.current.want ? 'blocked' : 'off'); };
  /** Turns sound on and checks that the browser let the video carry on. */
  const aloud = () => {
    const p = player.current, s = now.current;
    if (!p || s.trying || !s.id) return;
    s.trying = true; s.tried = true;
    const video = s.id, was = p.getPlayerState();
    p.unMute(); if (was !== PLAYING) p.playVideo();
    setTimeout(() => {
      s.trying = false;
      if (s.id !== video) return;
      const state = p.getPlayerState();
      if (!p.isMuted() && (state === PLAYING || state === BUFFERING)) report('on'); else silent();
    }, 700);
  };
  useImperativeHandle(handle, () => ({ sound(on) { now.current.want = on; if (on) aloud(); else { player.current?.mute(); report('off'); } },
    watching() { const p = player.current; try { return { on: !!p && !!now.current.id && p.getPlayerState() === PLAYING, length: p?.getDuration() || 0 }; } catch { return { on: false, length: 0 }; } } }));

  // Keep the player exactly over the slot of the slide in view. It scrolls with the feed because it lives inside it.
  useEffect(() => {
    const el = shell.current, feed = box.current, slide = feed?.querySelector(`[data-n="${n}"]`), slot = slide?.querySelector<HTMLElement>('[data-slot]');
    if (!el || !feed) return;
    if (!id || !slot) { el.style.visibility = 'hidden'; el.style.transform = 'none'; return; }
    const place = () => {
      const a = slot.getBoundingClientRect(), b = feed.getBoundingClientRect();
      Object.assign(el.style, { visibility: 'visible', width: `${a.width}px`, height: `${a.height}px`, transform: `translate(${a.left - b.left}px, ${a.top - b.top + feed.scrollTop}px)` });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(feed); watch.observe(slot); for (const x of slot.parentElement!.children) watch.observe(x);
    return () => watch.disconnect();
  }, [box, n, id]);

  useEffect(() => {
    const s = now.current;
    s.id = id; s.short = short; s.played = false;
    if (!id) { player.current?.pauseVideo(); return; }
    let late: ReturnType<typeof setTimeout> | undefined;
    // If sound kept a new video from starting, play it silently rather than not at all.
    const guard = () => { late = setTimeout(() => { const p = player.current; if (p && s.id === id && !s.played && !p.isMuted() && p.getPlayerState() !== BUFFERING) silent(); }, 3500); };
    if (player.current) { player.current.loadVideoById({ videoId: id }); guard(); } else if (!making.current) {
      making.current = true;
      loadApi().then((YT) => {
        const spot = document.createElement('div'); shell.current?.replaceChildren(spot);
        const p: YTPlayer = new YT.Player(spot, {
          host: 'https://www.youtube-nocookie.com', videoId: s.id || id, width: '100%', height: '100%',
          playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0, origin: location.origin },
          events: {
            onReady: () => { player.current = p; if (!s.id) p.pauseVideo(); else { if (s.id !== id) p.loadVideoById({ videoId: s.id }); p.playVideo(); } },
            onStateChange: ({ data }: { data: number }) => {
              if (!s.id) { if (data === PLAYING) p.pauseVideo(); return; }
              if (data === PLAYING) { s.played = true; if (s.want && !s.tried) aloud(); }
              if (data === ENDED && s.short) { p.seekTo(0, true); p.playVideo(); }
            },
          },
        });
      }).catch(() => { api = undefined; onFail(); });
    }
    return () => clearTimeout(late);
  }, [id, short]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // The first tap anywhere is what most browsers wait for. iPhones want it on the video itself, which the check below notices.
    const tap = () => { const s = now.current; if (s.want && s.sound === 'blocked' && !s.tapped && !s.trying) { s.tapped = true; if (s.id) aloud(); else s.tried = false; } }; // tapped on an article: the next video starts with sound
    document.addEventListener('click', tap); document.addEventListener('keydown', tap);
    const look = setInterval(() => {
      const p = player.current, s = now.current;
      if (p && !s.id && [PLAYING, BUFFERING].includes(p.getPlayerState())) p.pauseVideo(); // nothing plays once its slide has gone
      if (!p || !s.id || s.trying) return;
      const quiet = p.isMuted();
      if (!quiet && s.sound !== 'on' && p.getPlayerState() !== PAUSED) { s.want = true; report('on'); } else if (quiet && s.sound === 'on') { s.want = false; report('off'); } // changed in YouTube's own controls
    }, 500);
    return () => { document.removeEventListener('click', tap); document.removeEventListener('keydown', tap); clearInterval(look); };
  }, []);
  useEffect(() => () => { try { player.current?.destroy(); } catch { /* already gone */ } player.current = null; making.current = false; }, []);

  return <div className="player" ref={shell} style={{ visibility: 'hidden' }} />;
});

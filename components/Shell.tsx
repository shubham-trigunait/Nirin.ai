'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Face as Person } from '@/lib/people';
import { Face } from './Face';
import { Icon } from './Icons';
import { useProgress } from './learning';
import { Ring } from './Ring';
import { Today } from './Today';

const TABS = [['/', 'Feed', 'feed'], ['/ideas', 'Ideas', 'ideas'], ['/goals', 'Goals', 'goals'], ['/library', 'Library', 'library']] as const;

/** The person's own picture opens the menu, and the number beside it opens their progress. The middle names the screen, or holds 'mid'. Whatever the screen needs goes on the right. */
export function Shell({ at, face, right, mid, dark, glass, behind, back, title, children }: { mid?: React.ReactNode; at: string; face: Person; /** Shows a way back in place of the menu. */ back?: string; title?: string; right?: React.ReactNode; dark?: boolean; /** The bar sits on a picture, so it needs glass under it. */ glass?: boolean; /** Fills the screen behind everything. */ behind?: React.ReactNode; children: React.ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false), [day, setDay] = useState(false), p = useProgress();
  useEffect(() => { const d = menu.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <div className="app" data-dark={dark || undefined} data-glass={glass || undefined}>
      {behind}
      <header className="bar">
        <div className="left">{back ? <Link className="tap" href={back} aria-label="Back"><Icon name="right" flip /></Link> : <>
          <button className="tap ringed" onClick={() => setOpen(true)} aria-label="Menu"><Ring done={p?.posts ?? 0} goal={p?.goal ?? 10} size={48} width={3.5} /><Face photo={face.photo} size={36} /></button>
          {p && <button className="count" onClick={() => setDay(true)} aria-haspopup="dialog" aria-label={`Today: ${p.posts} of ${p.goal}`}><b>{p.posts}</b><span className="wide-only"> of </span><span className="slim-only">/</span>{p.goal}</button>}</>}</div>
        {title ? <h1 className="title">{title}</h1> : <div>{mid}</div>}
        <div className="right">{right ?? (at !== '/' && <Link className="tap" href="/" aria-label="Go to my feed"><Icon name="feed" /></Link>)}</div>
      </header>
      {children}
      {day && p && <Today p={p} onClose={() => setDay(false)} />}
      <dialog ref={menu} className="menu" aria-label="Menu" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === menu.current) setOpen(false); }}>
        <nav>
          <div className="menuhead"><Link className="whoami" href={face.username ? `/u/${face.username}` : '/welcome'} onClick={() => setOpen(false)}><Face photo={face.photo} size={52} />{face.username && <span><strong>@{face.username}</strong><small>My profile</small></span>}</Link><button className="tap" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button></div>
          {TABS.map(([href, label, icon]) => <Link key={href} href={href} aria-current={at === href ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name={icon} />{label}</Link>)}
          <Link href="/connectors" aria-current={at === '/connectors' ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name="connect" />Connectors</Link>
          <span className="gap" />
          <Link href="/settings" aria-current={at === '/settings' ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name="settings" />Settings</Link>
          <Link className="quiet" href="/about">About and privacy</Link>
        </nav>
      </dialog>
    </div>
  );
}

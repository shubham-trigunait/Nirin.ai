'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Face as Person } from '@/lib/people';
import { Face } from './Face';
import { Icon } from './Icons';

const TABS = [['/', 'Feed', 'feed'], ['/ideas', 'Ideas', 'ideas'], ['/goals', 'Goals', 'goals'], ['/library', 'Library', 'library']] as const;

/** The person's own picture opens the menu. Whatever the screen needs goes on the right. */
export function Shell({ at, face, right, dark, back, title, children }: { at: string; face: Person; /** Shows a way back in place of the menu. */ back?: string; title?: string; right?: React.ReactNode; dark?: boolean; children: React.ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { const d = menu.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <div className="app" data-dark={dark || undefined}>
      <header className="bar">
        {back ? <Link className="tap" href={back} aria-label="Back"><Icon name="right" flip /></Link> : <button className="tap" onClick={() => setOpen(true)} aria-label="Menu"><Face photo={face.photo} size={38} /></button>}
        {title && <strong className="title">{title}</strong>}
        <div className="right">{right}</div>
      </header>
      {children}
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

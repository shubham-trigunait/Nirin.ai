'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar, Icon } from './Icons';

const TABS = [['/', 'Feed', 'feed'], ['/ideas', 'Ideas', 'ideas'], ['/goals', 'Goals', 'goals'], ['/library', 'Library', 'library']] as const;

/** Menu on the left, Nirin in the middle, and whatever the screen needs on the right. */
export function Shell({ at, tagline, name, right, dark, children }: { at: string; tagline: string; name: string; right?: React.ReactNode; dark?: boolean; children: React.ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { const d = menu.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <div className="app" data-dark={dark || undefined}>
      <header className="bar">
        <button className="tap" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
        <Link className="who" href="/settings#you"><Avatar /><span><strong>{name}</strong><small>{tagline}</small></span></Link>
        <div className="right">{right}</div>
      </header>
      {children}
      <dialog ref={menu} className="menu" aria-label="Menu" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === menu.current) setOpen(false); }}>
        <nav>
          <div className="menuhead"><Avatar size={52} /><button className="tap" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button></div>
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

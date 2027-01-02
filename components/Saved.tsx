'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FORMATS, type FeedItem } from '@/lib/types';
import { Audience } from './Audience';
import { isPosted, outdated } from './posted';

/** The Library. Each item says who can see it, and that is where it is changed. */
export function Saved({ items }: { items: FeedItem[] }) {
  const router = useRouter(), [, again] = useState(0), [open, setOpen] = useState<FeedItem | null>(null);
  useEffect(() => { if (outdated()) router.refresh(); }, [router]); // coming back shows the list as it was
  return (
    <>
      <ul className="list kept">{items.map((i) => {
        const shared = isPosted(i.id, i.posted);
        return (
          <li key={i.id}>
            <Link href={`/?open=${i.id}&saved=1`} style={{ '--c': i.color ?? '#BFE0F6' } as React.CSSProperties}>
              {i.thumb ? <img src={i.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
              <span><strong>{i.title}</strong><small>{FORMATS[i.format]} by {i.creator}</small></span></Link>
            {i.platform !== 'email' && <button className="pill" data-on={shared || undefined} onClick={() => setOpen(i)} aria-label={`${shared ? 'Shared' : 'Only me'}. Change who can see ${i.title}`}>{shared ? 'Shared' : 'Share'}</button>}
          </li>);
      })}</ul>
      {open && <Audience id={open.id} title={open.title} url={open.url} onDone={() => again((n) => n + 1)} onClose={() => setOpen(null)} />}
    </>
  );
}

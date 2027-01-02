import Link from 'next/link';
import { FORMATS, type Format } from '@/lib/types';

type Row = { id: number; title: string; creator: string; thumb: string | null; format: string; color?: string | null };
export function Rows({ items, saved }: { items: Row[]; saved?: boolean }) {
  return <ul className="list">{items.map((i) => (
    <li key={i.id}><Link href={`/?open=${i.id}${saved ? '&saved=1' : ''}`} style={{ '--c': i.color ?? '#BFE0F6' } as React.CSSProperties}>
      {i.thumb ? <img src={i.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
      <span><strong>{i.title}</strong><small>{FORMATS[i.format as Format]} by {i.creator}</small></span></Link></li>))}</ul>;
}

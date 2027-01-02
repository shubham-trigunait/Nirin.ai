import type { Metadata } from 'next';
import Link from 'next/link';
import { Face } from '@/components/Face';
import { Feed } from '@/components/Feed';
import { Icon } from '@/components/Icons';
import { Shell } from '@/components/Shell';
import { Unhide } from '@/components/Unhide';
import { q } from '@/lib/db';
import { getFeed } from '@/lib/feed';
import { me } from '@/lib/me';
import { cleanUsername } from '@/lib/people';
import { LIVE } from '@/lib/post';
import { PLATFORMS } from '@/lib/types';

export const dynamic = 'force-dynamic';
const ROWS = 60;
type Props = { params: Promise<{ name: string }>; searchParams: Promise<{ open?: string; from?: string }> };
const named = async (p: Props['params']) => { const raw = (await p).name; try { return cleanUsername(decodeURIComponent(raw)); } catch { return ''; } };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: `@${await named(params)}`, robots: { index: false } }; }

/** What one person shares: a grid, and behind each square the same full-screen feed as everywhere else. Seen by members only, and holds nothing else about the person. */
export default async function Profile({ params, searchParams }: Props) {
  const { visitor, face, profile } = await me(), name = await named(params), { open, from } = await searchParams;
  const [who] = await q<{ id: string; username: string; photo: string; n: number; hidden: boolean }>(
    `select u.id, u.username, u.photo, (select count(*)::int from shares s join items i on i.id=s.item_id where s.visitor=u.id and s.state in ${LIVE} and i.status <> 'hidden') as n,
       exists (select 1 from mutes m where m.visitor=$2 and m.other=u.id) as hidden from users u where lower(u.username)=$1`, [name, visitor]);
  if (!who) return <Shell at="/u" face={face} back="/"><main className="page"><h1>Nobody here</h1><p>There is no one on Nirin called @{name.slice(0, 20)}. They may have changed their username.</p></main></Shell>;
  const at = /^\d{1,5}$/.test(from ?? '') ? Number(from) : 0, mine = who.id === visitor, here = `/u/${who.username}`;
  const items = who.hidden ? [] : await getFeed({ visitor, profile, person: who.username, limit: ROWS, offset: at });
  const start = open ? items.findIndex((i) => String(i.id) === open) : -1;
  if (start >= 0) return <Feed initial={items} start={start} person={who.username} back={at ? `${here}?from=${at}` : here} questions={[]} page={ROWS} since={new Date().toISOString()} face={face} topics={[]} own={[]} connect={false} />;
  return (
    <Shell at={mine ? '/u' : ''} face={face} back="/">
      <main className="page person">
        <header><Face photo={who.photo} size={84} /><div><h1>@{who.username}</h1><p>{who.n} {who.n === 1 ? 'post' : 'posts'} shared</p></div></header>
        {mine && <Link className="pill" href="/welcome">Edit profile</Link>}
        {who.hidden && <Unhide username={who.username} />}
        {items.length > 0 && <ul className="squares">{items.map((i) => (
          <li key={i.id}><Link href={`${here}?${at ? `from=${at}&` : ''}open=${i.id}`} style={{ '--c': i.color ?? '#BFE0F6' } as React.CSSProperties} aria-label={`${i.title} by ${i.creator}`}>
            {i.thumb ? <img src={i.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span><strong>{['linkedin', 'instagram'].includes(i.platform) && !i.creator.startsWith('On ') ? i.creator : i.title}</strong><small>{i.platform === 'web' ? i.creator : PLATFORMS[i.platform]}</small></span>}
            {['short', 'video'].includes(i.format) && i.thumb && <i><Icon name="play" fill /></i>}</Link></li>))}</ul>}
        {!items.length && !who.hidden && <p className="none">{mine ? 'Posts you share appear here. Open your Library and tap Share on something worth passing on.' : 'Nothing shared yet.'}</p>}
        {mine && !items.length && <Link className="solid" href="/library">Open my Library</Link>}
        <div className="btns">{at > 0 && <Link className="link" href={at > ROWS ? `${here}?from=${at - ROWS}` : here}>Newer</Link>}{who.n > at + ROWS && <Link className="link" href={`${here}?from=${at + ROWS}`}>Older</Link>}</div>
      </main>
    </Shell>
  );
}

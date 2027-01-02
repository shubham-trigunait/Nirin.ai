import type { Metadata } from 'next';
import Link from 'next/link';
import { Rows } from '@/components/Rows';
import { Shell } from '@/components/Shell';
import { me } from '@/lib/me';
import { cleanDay, learnedLately } from '@/lib/progress';

export const metadata: Metadata = { title: 'What I learned' };
export const dynamic = 'force-dynamic';

/** The last week of finished posts, a day at a time. The link carries the person's own date, because only their phone knows it. */
export default async function Page({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { visitor, face } = await me(), today = cleanDay((await searchParams).day), items = await learnedLately(visitor);
  const name = (d: string) => {
    const back = today ? Math.round((Date.parse(today) - Date.parse(d)) / 86400_000) : -1;
    return back === 0 ? 'Today' : back === 1 ? 'Yesterday' : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  };
  return (
    <Shell at="/learned" face={face} title="What I learned"><main className="page">
      {[...new Set(items.map((i) => i.day))].map((d) => <section key={d}><h2>{name(d)}</h2><Rows items={items.filter((i) => i.day === d)} /></section>)}
      {!items.length && <><p>Posts you read, watch or save are listed here for a week.</p><Link className="solid" href="/">Open my feed</Link></>}
    </main></Shell>
  );
}

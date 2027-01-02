import type { Metadata } from 'next';
import Link from 'next/link';
import { Saved } from '@/components/Saved';
import { Shell } from '@/components/Shell';
import { getFeed } from '@/lib/feed';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Library' };
export const dynamic = 'force-dynamic';

export default async function Library() {
  const { visitor, face, profile } = await me();
  const items = await getFeed({ visitor, profile, filters: { saved: '1' }, limit: 60 });
  return (
    <Shell at="/library" face={face}><main className="page"><h1>Library</h1>
      {items.length ? <Saved items={items} /> : <><p>Tap the bookmark on anything in your feed and it is kept here.</p><Link className="solid" href="/">Open my feed</Link></>}
    </main></Shell>
  );
}

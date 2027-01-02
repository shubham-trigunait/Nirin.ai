import type { Metadata } from 'next';
import { Goals } from '@/components/Goals';
import { Rows } from '@/components/Rows';
import { Shell } from '@/components/Shell';
import { getFeed } from '@/lib/feed';
import { me } from '@/lib/me';
import { GOALS } from '@/lib/persona';

export const metadata: Metadata = { title: 'Goals' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { visitor, face, profile } = await me();
  const help = Object.fromEntries(await Promise.all(GOALS.filter((g) => profile.goals[g.id]).map(async (g) => {
    const items = await getFeed({ visitor, profile: { ...profile, topics: [] }, tags: g.tags, limit: 2 });
    return [g.id, items.length ? <Rows key={g.id} items={items} /> : null] as const;
  })));
  return <Shell at="/goals" face={face} title="Goals"><main className="page"><p>Each goal brings more on that subject into your feed.</p><Goals mine={profile.goals}>{help}</Goals></main></Shell>;
}

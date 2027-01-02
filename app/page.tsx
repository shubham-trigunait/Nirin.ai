import { Feed } from '@/components/Feed';
import { Start } from '@/components/Start';
import { Landing } from '@/components/Landing';
import { signInReady } from '@/lib/account';
import { connections, mayConnect } from '@/lib/connect';
import { q } from '@/lib/db';
import { getFeed, PAGE } from '@/lib/feed';
import { me } from '@/lib/me';
import { chosenTopics, MOST_OWN, ownReady, ownTopics } from '@/lib/own';
import { unanswered } from '@/lib/persona';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ open?: string; saved?: string }> }) {
  const { open, saved } = await searchParams;
  const { visitor, user, face, profile } = await me(true);
  if (!user && signInReady()) return <Landing />;
  if (!profile.started) {
    const all = await q<{ id: number; name: string; color: string }>('select id, name, color from topics where owner is null order by lower(name)');
    return <div className="app"><Start all={all} own={await ownTopics(visitor)} most={MOST_OWN} canAdd={ownReady()} question={unanswered(profile.answers).find((x) => x.id === 'goal') ?? null} /></div>;
  }
  const since = new Date().toISOString();
  const first = /^\d{1,9}$/.test(open ?? '') ? await getFeed({ visitor, profile, only: Number(open), filters: saved === '1' ? { saved: '1' } : {} }) : [];
  const rest = await getFeed({ visitor, profile, exclude: first.map((i) => i.id), since, limit: PAGE - first.length });
  const pills = await q<{ id: number; name: string; color: string }>(`select id, name, color from topics where (owner is null or owner=$1) and ($2::text = '[]' or id in (select value::int from jsonb_array_elements_text($2::text::jsonb))) order by lower(name)`, [visitor, JSON.stringify(profile.topics)]);
  const connect = !!user && !(await connections(visitor)).length && await mayConnect(visitor);
  return <Feed key={`${open ?? ''} ${profile.topics.join()}`} initial={[...first, ...rest]} questions={unanswered(profile.answers)} page={PAGE} since={since} face={face} topics={pills} own={await chosenTopics(visitor, profile.topics)} connect={connect} opened={first.length ? (saved === '1' ? 'library' : 'list') : undefined} />;
}

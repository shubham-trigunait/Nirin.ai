import { Feed } from '@/components/Feed';
import { Topics } from '@/components/Topics';
import { Welcome } from '@/components/Welcome';
import { signInReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { q } from '@/lib/db';
import { getFeed, PAGE } from '@/lib/feed';
import { me } from '@/lib/me';
import { unanswered } from '@/lib/persona';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ open?: string; saved?: string; start?: string }> }) {
  const { open, saved, start } = await searchParams;
  const { visitor, user, profile } = await me();
  if (!profile.started && !user && start !== '1' && signInReady()) return <Welcome />;
  if (!profile.started) return <div className="app"><Topics first chosen={[]} all={await q('select id, name, color from topics order by id')} /></div>;
  const since = new Date().toISOString();
  const first = /^\d{1,9}$/.test(open ?? '') ? await getFeed({ visitor, profile, only: Number(open), filters: saved === '1' ? { saved: '1' } : {} }) : [];
  const rest = await getFeed({ visitor, profile, exclude: first.map((i) => i.id), since, limit: PAGE - first.length });
  return <Feed key={open ?? ''} initial={[...first, ...rest]} questions={unanswered(profile.answers)} page={PAGE} since={since} name={APP_NAME} tagline={TAGLINE} />;
}

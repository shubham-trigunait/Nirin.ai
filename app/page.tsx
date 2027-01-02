import { Feed } from '@/components/Feed';
import { Start } from '@/components/Start';
import { googleReady, phoneReady, signInReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { connections, mayConnect } from '@/lib/connect';
import { q } from '@/lib/db';
import { getFeed, PAGE } from '@/lib/feed';
import { emailReady } from '@/lib/mailer';
import { me } from '@/lib/me';
import { MOST_OWN, ownReady, ownTopics } from '@/lib/own';
import { unanswered } from '@/lib/persona';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ open?: string; saved?: string }> }) {
  const { open, saved } = await searchParams;
  const { visitor, user, profile } = await me(), own = await ownTopics(visitor);
  if (!profile.started) {
    // A topic with next to nothing in it would be a poor first impression, so it waits until it has filled up.
    const all = await q<{ id: number; name: string; color: string; n: number }>(`select id, name, color, (select count(*)::int from items i where i.topic_id=t.id and i.status='published') as n from topics t where owner is null order by id`);
    const full = all.filter((t) => t.n >= 5);
    return <div className="app"><Start all={full.length ? full : all} own={own} most={MOST_OWN} canAdd={ownReady()} question={unanswered(profile.answers).find((x) => x.id === 'goal') ?? null} signIn={!user && signInReady()} /></div>;
  }
  const since = new Date().toISOString();
  const first = /^\d{1,9}$/.test(open ?? '') ? await getFeed({ visitor, profile, only: Number(open), filters: saved === '1' ? { saved: '1' } : {} }) : [];
  const rest = await getFeed({ visitor, profile, exclude: first.map((i) => i.id), since, limit: PAGE - first.length });
  const join = !user && signInReady() ? { google: googleReady(), email: emailReady(), phone: phoneReady() } : null;
  const connect = !!user && !(await connections(visitor)).length && await mayConnect(visitor);
  return <Feed key={open ?? ''} initial={[...first, ...rest]} questions={unanswered(profile.answers)} page={PAGE} since={since} name={APP_NAME} tagline={TAGLINE} own={own.filter((t) => !profile.topics.length || profile.topics.includes(t.id))} join={join} connect={connect} />;
}

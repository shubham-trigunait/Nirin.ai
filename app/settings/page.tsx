import type { Metadata } from 'next';
import { Connections } from '@/components/Connections';
import { Knows } from '@/components/Knows';
import { Shell } from '@/components/Shell';
import { Topics } from '@/components/Topics';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { q } from '@/lib/db';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';
const NOTES: Record<string, string> = {
  'youtube-done': 'YouTube connected. Informative videos from the channels you follow join your feed after the next daily update.',
  'youtube-failed': 'YouTube did not share your channels. Try again, and allow access to view your account.',
  'youtube-cancelled': 'YouTube was not connected.', 'youtube-off': 'YouTube is not switched on yet.',
};

export default async function Settings({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const note = NOTES[(await searchParams).note ?? ''];
  const { visitor, profile, status } = await me();
  const [topics, follows] = await Promise.all([
    q<{ id: number; name: string; color: string }>('select id, name, color from topics order by id'),
    q<{ platform: string; handle: string; label: string }>('select platform, handle, label from follows where visitor=$1 order by label', [visitor]),
  ]);
  const env = process.env;
  const rows = [
    { id: 'youtube', name: 'YouTube', field: '@channel', on: !!env.YOUTUBE_API_KEY, connect: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      about: 'Add channels you like. If you connect your account, the channels you follow are read once and your sign-in is not kept.', off: 'You will be able to add your favourite channels here.' },
    { id: 'instagram', name: 'Instagram', field: '@creator', on: !!env.INSTAGRAM_TOKEN, about: 'Add creators by name. This works for business and creator accounts. Instagram does not let other apps see who you follow.', off: 'You will be able to add creators here.' },
    { id: 'x', name: 'X (Twitter)', field: '@account', on: !!env.X_BEARER_TOKEN, about: 'Add accounts by name.', off: 'You will be able to add accounts here.' },
    { id: 'linkedin', name: 'LinkedIn', field: 'Link to a post', on: true, about: 'LinkedIn does not share feeds with other apps. Paste a link to any post and it is saved to your Library.', off: '' },
  ];
  return (
    <Shell at="/settings" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Settings</h1>
        {note && <p className="notice" role="status">{note}</p>}
        <section><h2>Feed topics</h2><p>You only see items on the topics you choose.</p><Topics all={topics} chosen={profile.topics} /></section>
        <section><h2>Feed accounts</h2><p>Posts from these still have to be informative and on your topics.</p><Connections rows={rows} follows={follows} /></section>
        <section><h2>What is kept out</h2><p>Adult content, gambling and clickbait are always filtered out. This cannot be turned off. If something slips through, tap the thumbs down.</p></section>
        <section id="you"><h2>What I know about you</h2><p>{status}.</p><Knows answers={profile.answers} /></section>
      </main>
    </Shell>
  );
}

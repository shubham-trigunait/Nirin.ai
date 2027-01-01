import type { Metadata } from 'next';
import { Connections } from '@/components/Connections';
import { Shell } from '@/components/Shell';
import { ago } from '@/lib/ago';
import { YouTube } from '@/components/YouTube';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { connection, youtubeReady } from '@/lib/connect';
import { q } from '@/lib/db';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Connectors' };
export const dynamic = 'force-dynamic';
const NOTES: Record<string, string> = {
  failed: 'YouTube was not connected. Try again, and tick the box that allows viewing your YouTube account.',
  cancelled: 'YouTube was not connected.', off: 'Connecting YouTube is not ready yet.',
};

export default async function Connectors({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const note = NOTES[(await searchParams).note ?? ''];
  const { visitor } = await me(), env = process.env;
  const [yt, follows] = await Promise.all([connection(visitor),
    q<{ platform: string; handle: string; label: string }>(`select platform, handle, label from follows where visitor=$1 and via <> 'hidden' order by label`, [visitor])]);
  // An update that was cut off must not look busy for ever.
  const stuck = yt?.state === 'updating' && Date.now() - +new Date(yt.note) > 10 * 60_000;
  const rows = [
    { id: 'youtube', name: 'YouTube channels', field: '@channel', on: !!env.YOUTUBE_API_KEY || (!!yt && yt.state !== 'lapsed'), about: 'These shape your feed. Add others you like, or remove any you do not want.', off: 'Connect YouTube above to see your channels here.' },
    { id: 'instagram', name: 'Instagram', field: '@creator', on: !!env.INSTAGRAM_TOKEN, about: 'Add creators by name. This works for business and creator accounts. Instagram does not let other apps see who you follow.', off: 'You will be able to add creators here.' },
    { id: 'x', name: 'X (Twitter)', field: '@account', on: !!env.X_BEARER_TOKEN, about: 'Add accounts by name.', off: 'You will be able to add accounts here.' },
    { id: 'linkedin', name: 'LinkedIn', field: 'Link to a post', on: true, about: 'LinkedIn does not share feeds with other apps. Paste a link to any post and it is saved to your Library.', off: '' },
  ];
  return (
    <Shell at="/connectors" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Connectors</h1>
        <p>Bring your own accounts, and your feed gets closer to what you care about. Everything still has to be informative and on your topics.</p>
        {note && <p className="notice" role="status">{note}</p>}
        <YouTube ready={youtubeReady()} state={!yt ? 'none' : stuck ? 'problem' : (yt.state as 'working')} name={yt?.name ?? ''} found={yt?.found ?? 0}
          channels={follows.filter((f) => f.platform === 'youtube').length} when={yt?.synced_at ? ago(new Date(yt.synced_at).toISOString()) : ''} />
        <section><h2>Your accounts</h2><Connections rows={rows} follows={follows} /></section>
      </main>
    </Shell>
  );
}

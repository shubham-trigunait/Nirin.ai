import type { Metadata } from 'next';
import Link from 'next/link';
import { Connectors as List } from '@/components/Connectors';
import { Icon } from '@/components/Icons';
import { Shell } from '@/components/Shell';
import { ago } from '@/lib/ago';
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
    { id: 'youtube', name: 'YouTube', icon: 'play', field: 'Add a @channel', on: !!env.YOUTUBE_API_KEY || (!!yt && yt.state !== 'lapsed'), about: 'Finds new videos and Shorts from channels you follow and like, and for your topics.' },
    { id: 'instagram', name: 'Instagram', icon: 'camera', field: 'Add a @creator', on: !!env.INSTAGRAM_TOKEN, about: 'Add business or creator accounts. Instagram does not share who you follow.' },
    { id: 'x', name: 'X', icon: 'at', field: 'Add an @account', on: !!env.X_BEARER_TOKEN, about: 'Add accounts whose posts you want in your feed.' },
    { id: 'linkedin', name: 'LinkedIn', icon: 'work', field: 'Link to a post', on: true, about: 'Paste a link to a post and it is saved to your Library. LinkedIn does not share feeds.' },
  ];
  return (
    <Shell at="/connectors" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Connectors</h1>
        {note && <p className="notice" role="status">{note}</p>}
        <List rows={rows} follows={follows} yt={{ ready: youtubeReady(), state: !yt ? 'none' : stuck ? 'problem' : (yt.state as 'working'), name: yt?.name ?? '', found: yt?.found ?? 0, when: yt?.synced_at ? ago(new Date(yt.synced_at).toISOString()) : '' }} />
        <Link className="connrow sharerow" href="/connectors/share"><i><Icon name="share" /></i><span><strong>Share to Nirin</strong><small>Save from any app on your phone</small></span><Icon name="right" /></Link>
      </main>
    </Shell>
  );
}

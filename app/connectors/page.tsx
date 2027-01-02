import type { Metadata } from 'next';
import Link from 'next/link';
import { Connectors as List, type Linked } from '@/components/Connectors';
import { Icon } from '@/components/Icons';
import { Shell } from '@/components/Shell';
import { ago } from '@/lib/ago';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { connections, isStuck, mayConnect, MOST, ready } from '@/lib/connect';
import { q } from '@/lib/db';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Connectors' };
export const dynamic = 'force-dynamic';
const NOTES: Record<string, string> = {
  'failed-youtube': 'YouTube was not connected. Try again, and tick the box that allows viewing your YouTube account.',
  'failed-email': 'Your email was not connected. Try again, and tick the box that allows viewing your email.',
  cancelled: 'Nothing was connected.', off: 'That connector is not ready yet.', most: `You can connect up to ${MOST} accounts of one kind. Disconnect one first.`,
};

export default async function Connectors({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const note = NOTES[(await searchParams).note ?? ''];
  const { visitor } = await me(), env = process.env, may = await mayConnect(visitor);
  const [mine, follows] = await Promise.all([connections(visitor),
    q<{ platform: string; handle: string; label: string }>(`select platform, handle, label from follows where visitor=$1 and via <> 'hidden' order by label`, [visitor])]);
  const linked: Linked[] = mine.map((c) => ({ id: c.id, platform: c.platform, name: c.name, found: c.found, state: isStuck(c) ? 'problem' : (c.state as 'working'), when: c.synced_at ? ago(new Date(c.synced_at).toISOString()) : '' }));
  const rows = [
    { id: 'youtube', name: 'YouTube', icon: 'play', account: true, ready: may && ready.youtube(), thing: 'video', field: 'Add a @channel', on: !!env.YOUTUBE_API_KEY || mine.some((c) => c.platform === 'youtube' && c.state !== 'lapsed'), about: 'Finds new videos and Shorts from channels you follow and like, and for your topics.' },
    { id: 'email', name: 'Email', icon: 'mail', account: true, ready: may && ready.email(), thing: 'newsletter', field: '', on: false, about: 'Turns newsletters in your Gmail, such as Substack, into short summaries in your feed. Only you see them.' },
    { id: 'instagram', name: 'Instagram', icon: 'camera', account: false, ready: false, thing: 'post', field: 'Add a @creator', on: !!env.INSTAGRAM_TOKEN, about: 'Add business or creator accounts. Instagram does not share who you follow.' },
    { id: 'x', name: 'X', icon: 'at', account: false, ready: false, thing: 'post', field: 'Add an @account', on: !!env.X_BEARER_TOKEN, about: 'Add accounts whose posts you want in your feed.' },
    { id: 'linkedin', name: 'LinkedIn', icon: 'work', account: false, ready: false, thing: 'post', field: 'Link to a post', on: true, about: 'Paste a link to a post and it is saved to your Library. LinkedIn does not share feeds.' },
  ];
  return (
    <Shell at="/connectors" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Connectors</h1>
        {note && <p className="notice" role="status">{note}</p>}
        <List rows={rows} follows={follows} linked={linked} most={MOST} />
        <Link className="connrow sharerow" href="/connectors/share"><i><Icon name="share" /></i><span><strong>Share to Nirin</strong><small>Save from any app on your phone</small></span><Icon name="right" /></Link>
      </main>
    </Shell>
  );
}

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShareSetup } from '@/components/ShareSetup';
import { Shell } from '@/components/Shell';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { shareKey } from '@/lib/keep';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Share to Nirin' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { visitor, user, profile } = await me();
  if (!visitor || (!user && !profile.started)) redirect('/');
  const h = await headers(), host = h.get('host') ?? '';
  const base = process.env.SITE_URL?.replace(/\/$/, '') || `${/^localhost/.test(host) ? 'http' : 'https'}://${host}`;
  return (
    <Shell at="/connectors" name={APP_NAME} tagline={TAGLINE}><main className="page">
      <h1>Share to Nirin</h1>
      <p>Send a reel, post, video or article from any app straight to your Library.</p>
      <ShareSetup address={`${base}/api/share/${await shareKey(visitor)}`} shortcut={process.env.IOS_SHORTCUT_URL ?? ''} iphone={/iPhone|iPad/.test(h.get('user-agent') ?? '')} />
      <p><Link href="/connectors">Back to Connectors</Link></p>
    </main></Shell>
  );
}

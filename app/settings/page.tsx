import type { Metadata } from 'next';
import Link from 'next/link';
import { Knows } from '@/components/Knows';
import { Shell } from '@/components/Shell';
import { Topics } from '@/components/Topics';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { q } from '@/lib/db';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';
export default async function Settings() {
  const { profile, status } = await me();
  const topics = await q<{ id: number; name: string; color: string }>('select id, name, color from topics order by id');
  return (
    <Shell at="/settings" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Settings</h1>
        <section><h2>Feed topics</h2><p>You only see items on the topics you choose.</p><Topics all={topics} chosen={profile.topics} /></section>
        <section><h2>Connectors</h2><p>Use your own YouTube and other accounts to shape your feed.</p><Link className="solid" href="/connectors">Open connectors</Link></section>
        <section><h2>What is kept out</h2><p>Adult content, gambling and clickbait are always filtered out. This cannot be turned off. If something slips through, tap the thumbs down.</p></section>
        <section id="you"><h2>What I know about you</h2><p>{status}.</p><Knows answers={profile.answers} /></section>
      </main>
    </Shell>
  );
}

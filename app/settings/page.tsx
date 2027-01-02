import type { Metadata } from 'next';
import Link from 'next/link';
import { Account } from '@/components/Account';
import { Knows } from '@/components/Knows';
import { Shell } from '@/components/Shell';
import { Topics } from '@/components/Topics';
import { googleReady, phoneReady, signInReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { q } from '@/lib/db';
import { emailReady } from '@/lib/mailer';
import { me } from '@/lib/me';
import { MOST_OWN, ownReady, ownTopics } from '@/lib/own';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';
export default async function Settings({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const { visitor, user, profile, status } = await me(), taken = (await searchParams).note === 'taken';
  const ways = user ? await q<{ provider: string; label: string }>('select provider, label from identities where user_id=$1 order by created_at', [user.id]) : [];
  const topics = await q<{ id: number; name: string; color: string }>('select id, name, color from topics where owner is null order by lower(name)');
  return (
    <Shell at="/settings" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Settings</h1>
        {taken && <p className="notice" role="status">That Google account already belongs to another Nirin account.</p>}
        {(user || signInReady()) && <section id="account"><h2>Account</h2><Account name={user ? user.name : null} ways={ways} google={googleReady()} email={emailReady()} phone={phoneReady()} /></section>}
        <section><h2>Feed topics</h2><p>You only see items on the topics you choose.</p><Topics all={topics} own={await ownTopics(visitor)} chosen={profile.topics} most={MOST_OWN} canAdd={ownReady()} /></section>
        <section><h2>Connectors</h2><p>Use your own YouTube and other accounts to shape your feed.</p><Link className="solid" href="/connectors">Open connectors</Link></section>
        <section><h2>What is kept out</h2><p>Adult content, gambling and clickbait are always filtered out. This cannot be turned off. If something slips through, tap the thumbs down.</p></section>
        <section id="you"><h2>What I know about you</h2><p>{status}.</p><Knows answers={profile.answers} /></section>
      </main>
    </Shell>
  );
}

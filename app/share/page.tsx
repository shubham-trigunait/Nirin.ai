import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ShareSave } from '@/components/ShareSave';
import { Shell } from '@/components/Shell';
import { APP_NAME, TAGLINE } from '@/lib/brand';

export const metadata: Metadata = { title: 'Save', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Share({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams, pick = (k: string) => (typeof p[k] === 'string' ? (p[k] as string).slice(0, 2000) : '');
  const from = (await headers()).get('sec-fetch-site');
  return <Shell at="/share" name={APP_NAME} tagline={TAGLINE}><main className="page"><ShareSave shared={{ url: pick('url'), text: pick('text'), title: pick('title') }} ask={from !== 'none'} /></main></Shell>;
}

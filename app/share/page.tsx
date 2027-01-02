import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ShareSave } from '@/components/ShareSave';
import { Shell } from '@/components/Shell';
import { who } from '@/lib/visitor';
import { signInReady } from '@/lib/ways';

export const metadata: Metadata = { title: 'Save', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Share({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await who(await cookies()), face = { username: user?.username ?? '', photo: user?.photo ?? '' };
  if (signInReady() && !user?.joined) redirect('/signin?note=share');
  const p = await searchParams, pick = (k: string) => (typeof p[k] === 'string' ? (p[k] as string).slice(0, 2000) : '');
  const from = (await headers()).get('sec-fetch-site');
  return <Shell at="/share" face={face} title="Save"><main className="page"><ShareSave shared={{ url: pick('url'), text: pick('text'), title: pick('title') }} ask={from !== 'none'} /></main></Shell>;
}

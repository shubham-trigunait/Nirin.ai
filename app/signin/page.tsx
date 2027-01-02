import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Welcome } from '@/components/Welcome';
import { signInReady } from '@/lib/account';
import { me } from '@/lib/me';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';
const NOTES: Record<string, string> = { cancelled: 'You were not signed in.', failed: 'Google sign-in did not finish. Please try again.', share: 'Sign in first. Then share it to Nirin again.', mail: 'Sign in first, so that only you can see your newsletters.', taken: 'That Google account already belongs to another Nirin account.' };

export default async function Page({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const note = (await searchParams).note ?? '', { user } = await me(true);
  if (user) redirect(note === 'taken' ? '/settings?note=taken#account' : '/settings#account');
  if (!signInReady()) redirect('/');
  return <Welcome note={NOTES[note]} />;
}

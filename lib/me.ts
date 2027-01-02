import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Face } from './people';
import { tuned } from './persona';
import { profile, who } from './visitor';
import { signInReady } from './ways';

/** Everyone goes through the same steps in order: sign up, details, topics, and only then the rest. 'early' is for the pages that are those steps. */
export async function me(early = false) {
  const { id: visitor, user } = await who(await cookies());
  if (user && !user.joined) redirect('/welcome');
  const p = await profile(visitor);
  if (!early && signInReady() && (!user || !p.started)) redirect('/');
  const face: Face = { username: user?.username ?? '', photo: user?.photo ?? '' };
  return { visitor, user, face, profile: p, status: tuned(p.answers, Object.keys(p.goals)) };
}

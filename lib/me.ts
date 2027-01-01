import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { tuned } from './persona';
import { profile, who } from './visitor';

export async function me() {
  const { id: visitor, user } = await who(await cookies());
  if (user && !user.joined) redirect('/welcome'); // signing up is not finished
  const p = await profile(visitor);
  return { visitor, user, profile: p, status: tuned(p.answers, Object.keys(p.goals)) };
}

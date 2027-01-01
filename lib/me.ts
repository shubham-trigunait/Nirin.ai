import { cookies } from 'next/headers';
import { tuned } from './persona';
import { COOKIE, profile, valid } from './visitor';

export async function me() {
  const visitor = valid((await cookies()).get(COOKIE)?.value);
  const p = await profile(visitor);
  return { visitor, profile: p, status: tuned(p.answers, Object.keys(p.goals)) };
}

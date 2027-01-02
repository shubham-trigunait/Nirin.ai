import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Details } from '@/components/Details';
import { q } from '@/lib/db';
import { named } from '@/lib/people';
import { who } from '@/lib/visitor';

export const metadata: Metadata = { title: 'Your details' };
export const dynamic = 'force-dynamic';

/** The last step of signing up, and where the same details are changed later. */
export default async function Page() {
  const { user } = await who(await cookies());
  if (!user) redirect('/signin');
  // Nobody has to think of a username to get in. They get one, and can change it here or later.
  if (!user.username) {
    await named(user.id);
    if ((await q('select 1 from users where id=$1 and joined_at is not null and username is not null', [user.id])).length) redirect('/');
  }
  const [u] = await q<{ name: string; gender: string; born: string | null; city: string; country: string; username: string; photo: string }>(`select name, gender, to_char(born, 'YYYY-MM-DD') as born, city, country, coalesce(username, '') as username, photo from users where id=$1`, [user.id]);
  return <div className="app"><main className="start"><Details now={{ ...u, born: u.born ?? '' }} joined={user.joined} /></main></div>;
}

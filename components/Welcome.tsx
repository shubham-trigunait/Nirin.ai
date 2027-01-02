import Link from 'next/link';
import { googleReady, phoneReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { emailReady } from '@/lib/mailer';
import { Avatar } from './Icons';
import { SignIn } from './SignIn';

/** The first thing everyone sees. Nothing else opens until they have signed up. */
export function Welcome({ note }: { note?: string }) {
  return (
    <div className="app"><main className="start">
      <Avatar size={120} />
      <h1>{APP_NAME}</h1>
      <p>{TAGLINE}</p>
      <p>I find the best videos and articles on your topics and sum each one up in a few lines.</p>
      {note && <p className="notice" role="status">{note}</p>}
      <SignIn google={googleReady()} email={emailReady()} phone={phoneReady()} />
      <p className="tiny">New here or coming back, it is the same button. <Link href="/about#privacy">How we use your data</Link></p>
    </main></div>
  );
}

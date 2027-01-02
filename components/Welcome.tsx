import Link from 'next/link';
import { googleReady, phoneReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { emailReady } from '@/lib/mailer';
import { Avatar } from './Icons';
import { SignIn } from './SignIn';

export function Welcome({ note }: { note?: string }) {
  return (
    <div className="app"><main className="start">
      <Avatar size={120} />
      <h1>{APP_NAME}</h1>
      <p>{TAGLINE}</p>
      {note && <p className="notice" role="status">{note}</p>}
      <SignIn google={googleReady()} email={emailReady()} phone={phoneReady()} />
      <Link className="link" href="/">Not now</Link>
      <p className="tiny">Signing in keeps your feed, Library and goals the same on every device. <Link href="/about#privacy">How we use your data</Link></p>
    </main></div>
  );
}

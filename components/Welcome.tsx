import Link from 'next/link';
import { googleReady, phoneReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { emailReady } from '@/lib/mailer';
import { SignIn } from './SignIn';

/** The way in, for newcomers from Landing.tsx and for people who come back. */
export function Welcome({ note }: { note?: string }) {
  return (
    <div className="land alone"><main><section className="join"><div className="glass">
      <Link href="/" className="orb" aria-label={`About ${APP_NAME}`}><img src="/nirin.webp" width={320} height={320} alt="" /></Link>
      <h1>{APP_NAME}</h1>
      <p>{TAGLINE}</p>
      {note && <p className="notice" role="status">{note}</p>}
      <SignIn google={googleReady()} email={emailReady()} phone={phoneReady()} />
      <p className="tiny">New here or coming back, it is the same button. For people aged 18 and over. <Link href="/about#privacy">How we use your data</Link></p>
    </div></section></main></div>
  );
}

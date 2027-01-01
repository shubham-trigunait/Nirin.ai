import type { Metadata } from 'next';
import Link from 'next/link';
import { APP_NAME, CONTACT } from '@/lib/brand';

export const metadata: Metadata = { title: 'About and privacy' };

export default function About() {
  return (
    <main className="page narrow">
      <h1>About {APP_NAME}</h1>
      <p>{APP_NAME} collects videos, articles and posts that are worth your time and sorts them by topic and type. Nothing here is our own work. Every item names its owner and links to the original.</p>
      <h2>How items are chosen</h2>
      <p>Once a day we check a list of creators, searches and websites. Software reads the title and description of each new item, files it under a topic and scores how useful it looks. Your votes affect what ranks higher. Automated choices are sometimes wrong, so use Not useful when one misses.</p>
      <h2>If you own something shown here</h2>
      <p>Videos and posts play in the official player of the site they come from. For articles we show the headline, a short extract and a link. {CONTACT ? <>To have something removed, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</> : 'To have something removed, contact the site owner.'}</p>
      <h2>Privacy</h2>
      <p>You do not need an account. If you save or vote, we set one cookie holding a random ID so we can show you your saved items. It lasts a year and contains nothing about you. Clearing your cookies disconnects you from that list.</p>
      <p>Embedded players are run by YouTube, Instagram, X and LinkedIn, and podcast audio and some images load from their publishers. Those sites receive your IP address and may set their own cookies. {APP_NAME} uses YouTube API Services, so the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and <a href="https://policies.google.com/privacy">Google Privacy Policy</a> apply to YouTube content.</p>
      <p><Link href="/">Back to the feed</Link></p>
    </main>
  );
}

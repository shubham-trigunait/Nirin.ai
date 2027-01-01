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
      <p>Once a day we check a list of creators, searches and websites. Software reads the title and description of each new item, files it under a topic and scores how useful it looks. Your topics, answers and votes decide what you see first. It also checks that items suit a general audience and keeps adult content out. Automated choices are sometimes wrong, so use the thumbs down when one misses.</p>
      <h2>If you own something shown here</h2>
      <p>Videos and posts play in the official player of the site they come from. For articles we show the headline, a short summary written by AI or the opening lines, and a link. Summaries can contain mistakes, so check the original before relying on one. {CONTACT ? <>To have something removed, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</> : 'To have something removed, contact the site owner.'}</p>
      <h2>Privacy</h2>
      <p>You do not need an account. When you choose your topics we set one cookie holding a random ID. Stored with it are your topics, your answers to our questions, your goals, the accounts you add, and what you viewed, saved and voted on. We use these only to choose what you see. We do not ask for your name or email, and we do not sell or share this.</p>
      <p>If you connect YouTube, we read the list of channels you follow once and then give the access back. We never see your password. That list is deleted after 30 days or when you remove it. You can also withdraw access in your <a href="https://myaccount.google.com/permissions">Google account</a>.</p>
      <p>You can change any answer, or delete everything, in <Link href="/settings#you">Settings</Link>. Clearing your cookies disconnects this device from your profile.</p>
      <p>Embedded players are run by YouTube, Instagram, X and LinkedIn, and podcast audio and some images load from their publishers. Those sites receive your IP address and may set their own cookies. {APP_NAME} uses YouTube API Services, so the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and <a href="https://policies.google.com/privacy">Google Privacy Policy</a> apply to YouTube content.</p>
      <p><Link href="/">Back to the feed</Link></p>
    </main>
  );
}

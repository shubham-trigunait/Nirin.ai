import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './globals.css';
import { APP_NAME } from '@/lib/brand';

const ABOUT = 'Swap doomscrolling for short videos and article summaries picked for your job and interests.';
export const metadata: Metadata = {
  metadataBase: new URL('https://nirin.in'),
  title: { default: `${APP_NAME}: scroll something that helps you grow`, template: `%s | ${APP_NAME}` },
  description: ABOUT,
  // What WhatsApp and others show when someone shares a link. The picture is made by design/preview.py.
  openGraph: { type: 'website', siteName: APP_NAME, url: '/', title: `${APP_NAME}: scroll better`, description: ABOUT, images: [{ url: '/preview.jpg', width: 1200, height: 630, alt: `${APP_NAME}. Scroll better.` }] },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fdfeff', interactiveWidget: 'resizes-content' };

/** Every page is made per request, because its scripts carry that request's one-time code (proxy.ts). */
export default async function Root({ children }: { children: React.ReactNode }) {
  await connection();
  return <html lang="en"><body>{children}</body></html>;
}

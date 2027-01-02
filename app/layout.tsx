import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './globals.css';
import { APP_NAME } from '@/lib/brand';

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: scroll something that helps you grow`, template: `%s | ${APP_NAME}` },
  description: 'The average person scrolls for 42 days a year. Nirin makes it worth something: short videos and article summaries picked for your job and your interests.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fdfeff', interactiveWidget: 'resizes-content' };

/** Every page is made per request, because its scripts carry that request's one-time code (proxy.ts). */
export default async function Root({ children }: { children: React.ReactNode }) {
  await connection();
  return <html lang="en"><body>{children}</body></html>;
}

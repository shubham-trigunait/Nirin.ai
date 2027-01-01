import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './globals.css';
import { APP_NAME, TAGLINE } from '@/lib/brand';

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: ${TAGLINE}`, template: `%s | ${APP_NAME}` },
  description: 'A feed that helps you learn: short videos, article summaries and posts on the topics you choose.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fffaf2', interactiveWidget: 'resizes-content' };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

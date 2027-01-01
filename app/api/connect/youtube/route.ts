import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { begin, ready } from '@/lib/connect';
import { identify } from '@/lib/visitor';

/** Sends the person to Google's own sign-in page, asking only to view their YouTube account. */
export async function GET(req: NextRequest) {
  if (!ready.youtube()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  return (await identify(req)).remember(begin(req, 'youtube', randomUUID()));
}

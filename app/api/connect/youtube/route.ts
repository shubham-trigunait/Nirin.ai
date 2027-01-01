import { type NextRequest, NextResponse } from 'next/server';
import { begin, ready } from '@/lib/connect';
import { identify } from '@/lib/visitor';

/** Sends the person to Google's own sign-in page, asking only to view their YouTube account. */
export async function GET(req: NextRequest) {
  if (!ready.youtube()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  const { id, remember } = await identify(req);
  return remember(begin(req, 'youtube', id));
}

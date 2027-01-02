import { type NextRequest, NextResponse } from 'next/server';
import { begin, mayConnect, ready } from '@/lib/connect';
import { identify, member } from '@/lib/visitor';

/** Sends the person to Google's own sign-in page, asking only to view their YouTube account. */
export async function GET(req: NextRequest) {
  if (!ready.youtube()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  if (await member(req)) return NextResponse.redirect(new URL('/signin', req.url));
  const { id, remember } = await identify(req);
  if (!(await mayConnect(id))) return remember(NextResponse.redirect(new URL('/connectors?note=off', req.url)));
  return remember(begin(req, 'youtube', id));
}

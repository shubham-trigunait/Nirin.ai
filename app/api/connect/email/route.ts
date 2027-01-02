import { type NextRequest, NextResponse } from 'next/server';
import { begin, mayConnect, ready } from '@/lib/connect';
import { who } from '@/lib/visitor';

/** Mail is only connected to an account, never to an anonymous browser. */
export async function GET(req: NextRequest) {
  if (!ready.email()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  const { id, user } = await who(req.cookies);
  if (user && !(await mayConnect(id))) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  return user ? begin(req, 'email', id) : NextResponse.redirect(new URL('/signin?note=mail', req.url));
}

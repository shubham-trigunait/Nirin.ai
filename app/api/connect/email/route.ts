import { randomUUID } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { begin, ready } from '@/lib/connect';
import { who } from '@/lib/visitor';

/** Mail is only connected to an account, never to an anonymous browser. */
export async function GET(req: NextRequest) {
  if (!ready.email()) return NextResponse.redirect(new URL('/connectors?note=off', req.url));
  if (!(await who(req.cookies)).user) return NextResponse.redirect(new URL('/signin?note=mail', req.url));
  return begin(req, 'email', `mail.${randomUUID()}`);
}

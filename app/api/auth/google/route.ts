import { type NextRequest, NextResponse } from 'next/server';
import { googleReady, googleScopes } from '@/lib/account';
import { begin } from '@/lib/oauth';
import { who } from '@/lib/visitor';

/** Sends the person to Google to sign in. Asks for name and email, and for gender and birthday once Google has approved that. */
export async function GET(req: NextRequest) {
  if (!googleReady()) return NextResponse.redirect(new URL('/signin?note=failed', req.url));
  return begin(req, 'login', (await who(req.cookies)).id, { scope: googleScopes(), prompt: 'select_account' });
}

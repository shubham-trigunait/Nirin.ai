import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { busy } from '@/lib/limit';
import { cleanUsername, usernameProblem } from '@/lib/people';
import { who } from '@/lib/visitor';

/** Says while someone types whether a username can be theirs. */
export async function GET(req: NextRequest) {
  const no = await busy(req, 'username', 200); if (no) return no;
  const { user } = await who(req.cookies); if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const u = cleanUsername(req.nextUrl.searchParams.get('u'));
  const problem = usernameProblem(u) ?? ((await q('select 1 from users where lower(username)=$1 and id <> $2', [u, user.id])).length ? 'That username is taken' : null);
  return NextResponse.json({ problem });
}

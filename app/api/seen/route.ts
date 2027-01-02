import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { stayed, useful, type Told } from '@/lib/taste';
import { who } from '@/lib/visitor';
import { busy } from '@/lib/limit';

const isId = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31;

/** What someone did with posts: which they saw, how long they stayed on each, and whether they called one useful. */
export async function POST(req: NextRequest) {
  const no = await busy(req, 'seen', 3000); if (no) return no;
  const b = await req.json().catch(() => null);
  const visitor = (await who(req.cookies)).id;
  const ids = (Array.isArray(b?.ids) ? b.ids : []).filter(isId).slice(0, 30);
  const visits = new Map<number, Told>();
  for (const v of (Array.isArray(b?.visits) ? b.visits : []).slice(0, 30)) if (isId(v?.id) && typeof v.stay === 'number' && v.stay >= 0 && v.stay < 1e6) visits.set(v.id, { id: v.id, stay: v.stay });
  if (visitor && ids.length) {
    await q(`insert into views (visitor, item_id) select $1, id from items where id in (select value::int from jsonb_array_elements_text($2::text::jsonb)) on conflict do nothing`, [visitor, JSON.stringify(ids)]);
  }
  if (visitor && visits.size) await stayed(visitor, [...visits.values()]);
  if (visitor && isId(b?.useful?.id) && typeof b.useful.yes === 'boolean') await useful(visitor, b.useful.id, b.useful.yes);
  return NextResponse.json({ ok: true });
}

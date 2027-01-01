import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { COOKIE, valid } from '@/lib/visitor';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const visitor = valid(req.cookies.get(COOKIE)?.value);
  const ids = (Array.isArray(b?.ids) ? b.ids : []).filter((n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31).slice(0, 30);
  if (visitor && ids.length) {
    await q(`insert into views (visitor, item_id) select $1, id from items where id in (select value::int from jsonb_array_elements_text($2::text::jsonb)) on conflict do nothing`, [visitor, JSON.stringify(ids)]);
  }
  return NextResponse.json({ ok: true });
}

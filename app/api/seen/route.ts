import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { who } from '@/lib/visitor';
import { busy } from '@/lib/limit';

export async function POST(req: NextRequest) {
  const no = await busy(req, 'seen', 1500); if (no) return no;
  const b = await req.json().catch(() => null);
  const visitor = (await who(req.cookies)).id;
  const ids = (Array.isArray(b?.ids) ? b.ids : []).filter((n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31).slice(0, 30);
  if (visitor && ids.length) {
    await q(`insert into views (visitor, item_id) select $1, id from items where id in (select value::int from jsonb_array_elements_text($2::text::jsonb)) on conflict do nothing`, [visitor, JSON.stringify(ids)]);
  }
  return NextResponse.json({ ok: true });
}

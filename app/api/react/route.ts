import { type NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { identify } from '@/lib/visitor';
import { LIVE, unpost } from '@/lib/post';
import { busy } from '@/lib/limit';

export async function POST(req: NextRequest) {
  const no = await busy(req, 'react', 900); if (no) return no;
  const b = await req.json().catch(() => null);
  if (!b || !Number.isInteger(b.id) || b.id < 1 || b.id > 2147483647 || ![-1, 0, 1].includes(b.vote) || typeof b.saved !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const { id, remember } = await identify(req);
  const rows = await q(
    `insert into reactions (item_id, visitor, vote, saved) select id, $2, $3::int, $4::boolean from items i where id=$1::int
       and (status='published' or owner=$2 or (status <> 'hidden' and exists (select 1 from shares s where s.item_id=i.id and s.state in ${LIVE})) or (status <> 'hidden' and exists (select 1 from finds f join topics t on t.id=f.topic_id where f.item_id=i.id and t.owner=$2)) or (status in ('private', 'found', 'rejected') and exists (select 1 from reactions r where r.item_id=i.id and r.visitor=$2)))
     on conflict (item_id, visitor) do update set vote=excluded.vote, saved=excluded.saved, updated_at=now() returning item_id`,
    [b.id, id, b.vote, b.saved]);
  if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!b.saved) await unpost(id, b.id); // only saved things are shared
  return remember(NextResponse.json({ ok: true }));
}

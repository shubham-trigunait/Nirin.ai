import { after, type NextRequest, NextResponse } from 'next/server';
import { allow, busy, told } from '@/lib/limit';
import { addTopic, chosenTopics, grow, ownReady, removeTopic } from '@/lib/own';
import { later } from '@/lib/later';
import { topUp } from '@/lib/run';
import { identify, member, profile, who } from '@/lib/visitor';

export const maxDuration = 300;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The topics this person chose that are new, and whether their first items are ready. */
export async function GET(req: NextRequest) {
  const no = await busy(req, 'topics', 900); if (no) return no;
  later('top up', topUp);
  const { id } = await who(req.cookies);
  return NextResponse.json(await chosenTopics(id, (await profile(id)).topics));
}

/** Adds a topic, or says which shared one already covers it. Its items are found after the reply has been sent. */
export async function POST(req: NextRequest) {
  if (!ownReady()) return fail('Adding your own topics is not switched on yet');
  const no = await busy(req, 'topic', 30, 60); if (no) return no;
  const shut = await member(req); if (shut) return shut;
  const b = await req.json().catch(() => null), { id, remember } = await identify(req);
  try {
    const r = await addTopic(id, b?.name, b?.anyway === true, () => allow(`topic ${id}`, 8, 1440));
    if ('topic' in r) after(() => grow(r.topic.id));
    return remember(NextResponse.json(r));
  } catch (e) { return fail(told(e)); }
}

export async function DELETE(req: NextRequest) {
  const no = await busy(req, 'topics', 900); if (no) return no;
  const b = await req.json().catch(() => null), { id } = await identify(req);
  if (!Number.isInteger(b?.id) || b.id < 1 || b.id > 2147483647) return fail('Invalid request');
  await removeTopic(id, b.id);
  return NextResponse.json({ ok: true });
}

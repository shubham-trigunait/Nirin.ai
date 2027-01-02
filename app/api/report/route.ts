import { type NextRequest, NextResponse } from 'next/server';
import { busy, told } from '@/lib/limit';
import { mute, report, unmute } from '@/lib/post';
import { member, who } from '@/lib/visitor';

/** { id } reports something a person shared. { mute: username } hides everything from that person. */
export async function POST(req: NextRequest) {
  const shut = await busy(req, 'report', 60) ?? await member(req); if (shut) return shut;
  const b = await req.json().catch(() => null), { id } = await who(req.cookies);
  try {
    if (typeof b?.mute === 'string') await mute(id, b.mute.slice(0, 40));
    else if (Number.isInteger(b?.id) && b.id > 0 && b.id < 2 ** 31) await report(id, b.id);
    else return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  } catch (e) { return NextResponse.json({ error: told(e) }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}
/** { mute: username } shows a hidden person again. */
export async function DELETE(req: NextRequest) {
  const shut = await busy(req, 'report', 60) ?? await member(req); if (shut) return shut;
  const b = await req.json().catch(() => null);
  if (typeof b?.mute === 'string') await unmute((await who(req.cookies)).id, b.mute.slice(0, 40));
  return NextResponse.json({ ok: true });
}

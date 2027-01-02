import type { NextRequest } from 'next/server';
import { same } from '@/lib/auth';
import { explore } from '@/lib/explore';

export const maxDuration = 300;

/** Once a day: looks through older YouTube videos for every topic. Kept apart from the main collection, so that neither runs out of time. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Not allowed', { status: 401 });
  return Response.json({ summary: await explore(40) });
}

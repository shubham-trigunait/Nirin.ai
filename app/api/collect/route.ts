import type { NextRequest } from 'next/server';
import { same } from '@/lib/auth';
import { collect } from '@/lib/run';

export const maxDuration = 300;

/** Called three times a day by Vercel Cron, which sends CRON_SECRET for us. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Not allowed', { status: 401 });
  return Response.json({ summary: await collect() });
}

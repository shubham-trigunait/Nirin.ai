import type { NextRequest } from 'next/server';
import { same } from '@/lib/auth';
import { growAll, ownReady } from '@/lib/own';

export const maxDuration = 300;

/** Daily update of the topics people added themselves. Kept apart from the main collection, so that neither runs out of time. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Not allowed', { status: 401 });
  return Response.json({ summary: ownReady() ? await growAll() : 'The AI is not connected' });
}

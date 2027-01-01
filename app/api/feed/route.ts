import type { NextRequest } from 'next/server';
import { cleanFilters, getFeed } from '@/lib/feed';

export async function GET(req: NextRequest) {
  const p = Object.fromEntries(req.nextUrl.searchParams);
  const offset = Math.min(5000, Math.max(0, parseInt(p.offset ?? '0', 10) || 0));
  const items = await getFeed(cleanFilters(p), req.cookies.get('sift_visitor')?.value ?? '', offset);
  return Response.json(items, { headers: { 'cache-control': 'private, no-store' } });
}

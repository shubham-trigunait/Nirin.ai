import type { NextRequest } from 'next/server';
import { q } from '@/lib/db';

/** A profile picture. The address is random and changes with the picture, so browsers may keep it. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p] = /^[\da-f-]{36}$/.test(id) ? await q<{ data: string }>('select data from photos where id=$1', [id]) : [];
  if (!p) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(new Uint8Array(Buffer.from(p.data, 'base64')), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'cache-control': 'private, max-age=604800, immutable' } });
}

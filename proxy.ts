import { randomBytes } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';

const DEV = process.env.NODE_ENV !== 'production';
/** What a page may load. Scripts run only with this request's one-time code, so injected ones do nothing. Keep the frames in step with embedUrl() in components/Slide.tsx. */
const policy = (nonce: string) => [
  `default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? ` 'unsafe-eval'` : ''}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: https:`, `media-src https:`, `font-src 'self'`, `connect-src 'self'${DEV ? ' ws:' : ''}`,
  `frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.instagram.com https://platform.twitter.com https://www.linkedin.com`,
  `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`, ...(DEV || process.env.INSECURE_COOKIES ? [] : ['upgrade-insecure-requests']),
].join('; ');

export function proxy(req: NextRequest) {
  const api = req.nextUrl.pathname.startsWith('/api/');
  // Changes are accepted only from our own pages. The iPhone Shortcut is not a page, and carries its own key instead of cookies.
  if (api && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !/^\/api\/share\/[^/]+$/.test(req.nextUrl.pathname)) {
    const origin = req.headers.get('origin'), site = req.headers.get('sec-fetch-site');
    let ours = false;
    try { ours = !!origin && new URL(origin).host === req.headers.get('host'); } catch { /* not an address */ }
    if (!ours || (site && site !== 'same-origin')) return NextResponse.json({ error: 'That request did not come from Nirin' }, { status: 403 });
  }
  if (req.nextUrl.pathname.startsWith('/api/photo/')) return NextResponse.next(); // says itself how long it may be kept
  if (api) { const res = NextResponse.next(); res.headers.set('cache-control', 'private, no-store'); return res; }
  const nonce = randomBytes(18).toString('base64'), csp = policy(nonce), headers = new Headers(req.headers);
  headers.set('x-nonce', nonce); headers.set('content-security-policy', csp); // Next puts the code on its own scripts
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('content-security-policy', csp);
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|.*\\.(?:png|jpg|webp|svg|ico|webmanifest|txt)$).*)'] };

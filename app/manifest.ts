import type { MetadataRoute } from 'next';
import { APP_NAME } from '@/lib/brand';
/** Lets people add the site to their home screen, where it opens full screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: APP_NAME, short_name: APP_NAME, id: '/', start_url: '/', display: 'standalone', background_color: '#fdfeff', theme_color: '#fdfeff',
    // Android shows Nirin in its share menu once the app is on the home screen.
    share_target: { action: '/share', method: 'GET', enctype: 'application/x-www-form-urlencoded', params: { title: 'title', text: 'text', url: 'url' } },
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
}

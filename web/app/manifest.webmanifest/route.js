// Manifest voor "Zet op beginscherm". Wie al toegang heeft, krijgt de groepslink als startpagina,
// zodat de geïnstalleerde app (met eigen cookies op iOS) meteen binnenkomt.
import { cookies } from 'next/headers'
import { KEY_COOKIE } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  const jar = await cookies()
  const key = jar.get(KEY_COOKIE)?.value
  const ok = process.env.GROUP_KEY && key === process.env.GROUP_KEY
  const manifest = {
    name: 'BandjesApp',
    short_name: 'Bandjes',
    description: 'Concerten met de groep',
    id: '/',
    start_url: ok ? `/join?k=${encodeURIComponent(key)}` : '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0f7a4a',
    theme_color: '#0f7a4a',
    lang: 'nl',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ],
    // Android: "Delen → BandjesApp" vanuit WhatsApp of de browser
    share_target: { action: '/nieuw', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } }
  }
  return new Response(JSON.stringify(manifest), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-store' }
  })
}

// Voorbeeldplaatje voor WhatsApp/iMessage als iemand een concertlink deelt.
import { ImageResponse } from 'next/og'
import { sql } from '@/lib/db'
import { poster } from '@/lib/poster'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Concert in de BandjesApp'

export default async function Image({ params }) {
  const { id } = await params
  const [c] = await sql`select artist, date::text as d, venue, city from concerts where id = ${decodeURIComponent(id)}`
  const p = poster(c?.artist || 'BandjesApp')
  const date = c ? new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' }).format(new Date(c.d + 'T12:00:00Z')) : ''
  const name = (c?.artist || 'BandjesApp').toUpperCase()
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: 64, color: '#f6f0ff',
        background: `radial-gradient(circle at 25% 20%, ${p['--pa']} 0, transparent 55%), radial-gradient(circle at 80% 90%, ${p['--pb']} 0, transparent 60%), #160c24` }}>
        <div style={{ fontSize: 30, fontWeight: 700, color: '#ffb400', marginBottom: 12 }}>BANDJESAPP</div>
        <div style={{ fontSize: name.length > 22 ? 72 : name.length > 14 ? 96 : 128, fontWeight: 900, lineHeight: 0.95, letterSpacing: -2 }}>{name}</div>
        {c && <div style={{ fontSize: 40, marginTop: 20, fontWeight: 600 }}>{date}</div>}
        {c && <div style={{ fontSize: 36, marginTop: 6, opacity: 0.85 }}>{[c.venue, c.city].filter(Boolean).join(', ')}</div>}
      </div>
    ),
    size
  )
}

// iCalendar (.ics) voor "Zet in agenda" en het agenda-abonnement.
import { createHmac } from 'node:crypto'

const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
const ymd = (d) => String(d).slice(0, 10).replace(/-/g, '')
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
const nextDay = (d) => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10) }
// Regels langer dan 75 tekens vouwen (RFC 5545).
const fold = (line) => line.match(/.{1,73}/gu)?.join('\r\n ') ?? line

export function vevent(c, base) {
  const url = `${base}/c/${encodeURIComponent(c.id)}`
  const desc = [c.why, c.note, c.link ? `Kaarten/info: ${c.link}` : '', `BandjesApp: ${url}`].filter(Boolean).join('\n')
  return [
    'BEGIN:VEVENT',
    `UID:${c.id}@bandjesapp`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;VALUE=DATE:${ymd(c.date)}`,
    `DTEND;VALUE=DATE:${ymd(nextDay(c.date))}`,
    `SUMMARY:${esc('🎸 ' + c.artist)}`,
    c.venue || c.city ? `LOCATION:${esc([c.venue, c.city].filter(Boolean).join(', '))}` : null,
    `DESCRIPTION:${esc(desc)}`,
    `URL:${url}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(c.artist + ' vanavond!')}`, 'TRIGGER:PT12H', 'END:VALARM',
    'END:VEVENT'
  ].filter(Boolean)
}

export function calendar(concerts, base, name = 'BandjesApp') {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BandjesApp//NL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Europe/Amsterdam', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    ...concerts.flatMap((c) => vevent(c, base)), 'END:VCALENDAR']
  return lines.map(fold).join('\r\n') + '\r\n'
}

export const baseUrl = (req) => {
  const u = new URL(req.url)
  const host = req.headers.get('x-forwarded-host') || u.host
  const proto = req.headers.get('x-forwarded-proto') || u.protocol.replace(':', '')
  return `${proto}://${host}`
}

/** Persoonlijk, niet te raden token voor de agenda-feed van één lid. */
export function feedToken(memberId) {
  const sig = createHmac('sha256', process.env.GROUP_KEY || 'x').update(`agenda:${memberId}`).digest('hex').slice(0, 20)
  return `${memberId}-${sig}`
}
export function memberFromToken(token) {
  const id = Number(String(token).split('-')[0])
  return id && feedToken(id) === token ? id : null
}

export const icsHeaders = (filename) => ({
  'content-type': 'text/calendar; charset=utf-8',
  'content-disposition': `inline; filename="${filename}"`,
  'cache-control': 'no-store'
})

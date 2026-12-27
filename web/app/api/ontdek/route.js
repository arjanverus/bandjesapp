// Ontdek: de Concertradar stuurt hier wekelijks ~5 artiesten heen die lijken op de favorieten van de groep.
// POST { week?: 'YYYY-MM-DD', artists: [{ artist, because, link? }] }   GET: eerder voorgestelde artiesten (om herhaling te voorkomen).
// Header: Authorization: Bearer <IMPORT_TOKEN>
import { sql } from '@/lib/db'
import { ensureDiscover, saveDiscover } from '@/lib/discover'
import { push } from '@/lib/push'

const ok = (req) => process.env.IMPORT_TOKEN && req.headers.get('authorization') === `Bearer ${process.env.IMPORT_TOKEN}`
const monday = () => { const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10) }

export async function GET(req) {
  if (!ok(req)) return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  await ensureDiscover()
  const rows = await sql`select week::text as week, artist from discover order by week desc, id`
  return Response.json({ suggested: rows })
}

export async function POST(req) {
  if (!ok(req)) return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  let body
  try { body = await req.json() } catch { return Response.json({ error: 'geen geldige JSON' }, { status: 400 }) }
  const list = Array.isArray(body) ? body : body?.artists
  if (!Array.isArray(list) || !list.length) return Response.json({ error: 'artists ontbreekt' }, { status: 400 })
  const week = /^\d{4}-\d{2}-\d{2}$/.test(body?.week || '') ? body.week : monday()
  const n = await saveDiscover(week, list)
  // Eén melding per week, de eerste keer dat de lijst binnenkomt.
  const [fresh] = await sql`insert into discover_weeks (week, notified_at) values (${week}, now()) on conflict do nothing returning week`
  let sent = 0
  if (fresh && n) {
    const names = list.slice(0, 3).map((x) => x.artist).join(', ')
    sent = (await push('all', { title: `🎧 ${n} artiesten om te ontdekken`, body: `${names}${n > 3 ? ' en meer' : ''}. Lijkt op wat jullie leuk vinden.`, url: '/#ontdek', tag: `ontdek-${week}` })).sent || 0
  }
  return Response.json({ ok: true, week, saved: n, sent })
}

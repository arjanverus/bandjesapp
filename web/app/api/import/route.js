// POST de Concertradar-lijst (concerts.json) hierheen. Header: Authorization: Bearer <IMPORT_TOKEN>
import { sql } from '@/lib/db'
import { radarToConcerts } from '@/lib/radar'
import { notifyFavorites, notifyRadarDigest } from '@/lib/favorites'

export async function POST(req) {
  const auth = req.headers.get('authorization') || ''
  if (!process.env.IMPORT_TOKEN || auth !== `Bearer ${process.env.IMPORT_TOKEN}`) {
    return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  }
  let body
  try { body = await req.json() } catch { return Response.json({ error: 'geen geldige JSON' }, { status: 400 }) }
  const rows = radarToConcerts(Array.isArray(body) ? body : body?.concerts)
  await sql`alter table concerts add column if not exists why text`
  let n = 0
  for (const c of rows) {
    await sql`
      insert into concerts (id, artist, date, venue, city, link, price, note, why, source, sale_start, presales)
      values (${c.id}, ${c.artist}, ${c.date}, ${c.venue}, ${c.city}, ${c.link}, ${c.price}, ${c.note}, ${c.why}, 'concertradar', ${c.sale_start}, ${sql.json(c.presales)})
      on conflict (id) do update set
        artist = excluded.artist, date = excluded.date, venue = excluded.venue, city = excluded.city,
        link = excluded.link, price = excluded.price, note = excluded.note, why = excluded.why,
        sale_start = excluded.sale_start, presales = excluded.presales, updated_at = now()
      where concerts.source = 'concertradar'`
    n++
  }
  const fav = await notifyFavorites().catch((e) => ({ error: e.message }))
  const digest = await notifyRadarDigest().catch((e) => ({ error: e.message }))
  return Response.json({ ok: true, imported: n, favorites: fav, digest })
}

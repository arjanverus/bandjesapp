// Smaak en woonplaats van de groep, voor de Concertradar. Header: Authorization: Bearer <IMPORT_TOKEN>
// artists: favorieten met fans · seen: al geziene artiesten (concerthistorie) · members: per persoon woonplaats + reistijd
import { sql } from '@/lib/db'
import { allFavorites, norm } from '@/lib/favorites'
import { ensureHistory } from '@/lib/history'
import { ensureMemberAuth } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET(req) {
  const auth = req.headers.get('authorization') || ''
  if (!process.env.IMPORT_TOKEN || auth !== `Bearer ${process.env.IMPORT_TOKEN}`) {
    return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  }
  await ensureMemberAuth()
  await ensureHistory()
  await sql`alter table members add column if not exists city text`
  await sql`alter table members add column if not exists max_travel int`

  const byArtist = new Map()
  for (const f of await allFavorites()) {
    const k = norm(f.artist)
    if (!byArtist.has(k)) byArtist.set(k, { artist: f.artist, fans: [] })
    const caps = (x) => (x.match(/[A-Z]/g) || []).length
    if (caps(f.artist) > caps(byArtist.get(k).artist)) byArtist.get(k).artist = f.artist // nette schrijfwijze tonen
    if (!byArtist.get(k).fans.includes(f.name)) byArtist.get(k).fans.push(f.name)
  }
  const artists = [...byArtist.values()].sort((a, b) => b.fans.length - a.fans.length || a.artist.localeCompare(b.artist))

  const seenRows = await sql`
    select min(a.artist) as artist, count(*)::int as times, array_agg(distinct m.name) as by, max(a.date)::text as last
    from attended a join members m on m.id = a.member_id where not m.opted_out
    group by split_part(a.key, '|', 1) order by count(*) desc, min(a.artist) limit 300`

  const members = await sql`
    select name, city, coalesce(max_travel, 60) as max_travel from members
    where not opted_out and (claimed_at is not null or city is not null) order by lower(name)`

  return Response.json({ artists, seen: seenRows, members })
}

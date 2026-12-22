// Favoriete artiesten van de groep, voor de Concertradar. Header: Authorization: Bearer <IMPORT_TOKEN>
import { allFavorites } from '@/lib/favorites'

export const dynamic = 'force-dynamic'

export async function GET(req) {
  const auth = req.headers.get('authorization') || ''
  if (!process.env.IMPORT_TOKEN || auth !== `Bearer ${process.env.IMPORT_TOKEN}`) {
    return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  }
  const byArtist = new Map()
  for (const f of await allFavorites()) {
    const k = f.artist.toLowerCase()
    if (!byArtist.has(k)) byArtist.set(k, { artist: f.artist, fans: [] })
    byArtist.get(k).fans.push(f.name)
  }
  const artists = [...byArtist.values()].sort((a, b) => b.fans.length - a.fans.length || a.artist.localeCompare(b.artist))
  return Response.json({ artists })
}

// Setlists via setlist.fm. Zonder SETLISTFM_API_KEY alleen een zoeklink.
import { norm } from './favorites'

export const setlistSearchUrl = (artist) => `https://www.setlist.fm/search?query=${encodeURIComponent(artist)}`

/** Laatste setlist met nummers van deze artiest, of null. Een dag gecachet. */
export async function latestSetlist(artist) {
  const key = process.env.SETLISTFM_API_KEY
  if (!key || !artist) return null
  try {
    const res = await fetch(`https://api.setlist.fm/rest/1.0/search/setlists?artistName=${encodeURIComponent(artist)}&p=1`, {
      headers: { 'x-api-key': key, accept: 'application/json', 'accept-language': 'en' },
      next: { revalidate: 60 * 60 * 24 }
    })
    if (!res.ok) return null
    const data = await res.json()
    const want = norm(artist)
    for (const s of data.setlist || []) {
      if (norm(s.artist?.name) !== want) continue
      const songs = (s.sets?.set || []).flatMap((set) => (set.song || []).filter((x) => x.name).map((x) => ({ name: x.name, encore: !!set.encore, cover: x.cover?.name || null })))
      if (songs.length < 3) continue
      const [d, m, y] = String(s.eventDate).split('-')
      return { date: `${y}-${m}-${d}`, venue: s.venue?.name, city: s.venue?.city?.name, url: s.url, songs }
    }
  } catch (e) {
    console.error('setlist.fm mislukt', e.message)
  }
  return null
}

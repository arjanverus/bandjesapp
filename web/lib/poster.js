// Een eigen "poster" per artiest: kleuren afgeleid van de naam, zodat elk concert er anders uitziet.
function hash(s) {
  let h = 2166136261
  for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return h >>> 0
}

const PALETTES = [
  ['#ff3d7f', '#ffb400'], ['#7b5cff', '#ff4fd8'], ['#00d1b2', '#3d7bff'], ['#ff6a3d', '#ffd23d'],
  ['#ff2e4d', '#7b2bff'], ['#18e0ff', '#b6ff3d'], ['#ff8a00', '#ff2e93'], ['#9dff6a', '#00b3ff']
]

export function poster(artist = '') {
  const h = hash(artist.toLowerCase())
  const [a, b] = PALETTES[h % PALETTES.length]
  const x = 15 + (h >> 4) % 60
  const y = 10 + (h >> 9) % 40
  const angle = (h >> 13) % 180
  return {
    '--pa': a,
    '--pb': b,
    background:
      `radial-gradient(circle at ${x}% ${y}%, ${a} 0, transparent 55%),` +
      `radial-gradient(circle at ${100 - x}% ${100 - y / 2}%, ${b} 0, transparent 60%),` +
      `repeating-linear-gradient(${angle}deg, rgba(255,255,255,.06) 0 2px, transparent 2px 9px),` +
      `#160c24`
  }
}

/** Is de link een echte concertpagina, of een algemene agenda/zoekpagina? */
export function linkKind(link) {
  if (!link) return null
  try {
    const u = new URL(link)
    if (/\/search/.test(u.pathname) || u.searchParams.has('q')) return 'zoek'
    if (u.pathname === '/' || /^\/(en|nl)?\/?(program|programma|agenda)\/?$/.test(u.pathname)) return 'agenda'
    return 'concert'
  } catch { return null }
}

export function daysUntil(date) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date())
  return Math.round((new Date(date + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000)
}

export function countdown(date) {
  const d = daysUntil(date)
  if (d <= 0) return 'Vanavond!'
  if (d === 1) return 'Morgen!'
  if (d < 14) return `Nog ${d} dagen`
  if (d < 60) return `Nog ${Math.round(d / 7)} weken`
  return `Nog ${Math.round(d / 30)} maanden`
}

export const spotifyUrl = (artist) => `https://open.spotify.com/search/${encodeURIComponent(artist)}`

// Lettergrootte zodat het langste woord van de artiestnaam op één regel past.
export function nameSize(artist, maxPx) {
  const longest = Math.max(4, ...String(artist || '').split(/\s+/).map((w) => w.length))
  return { fontSize: `min(${maxPx}px, calc(78vw / ${(longest * 0.5).toFixed(2)}))` }
}

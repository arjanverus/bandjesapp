// Zet de Concertradar-lijst (concerts.json) om naar rijen voor de database.
const SKIP = new Set(['buiten bereik'])

function parsePresales(p) {
  if (!p) return []
  if (Array.isArray(p)) return p
  try { const x = JSON.parse(p); return Array.isArray(x) ? x : [] } catch { return [] }
}

export function radarToConcerts(list) {
  const out = []
  for (const r of list || []) {
    if (!r?.id || !r.artist || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) continue
    if (SKIP.has(r.category)) continue
    const presales = parsePresales(r.presales).filter((p) => p?.start)
    const starts = [...presales.map((p) => p.start), r.presale].filter(Boolean).map((s) => new Date(s)).filter((d) => !isNaN(d))
    const sale_start = starts.length ? new Date(Math.min(...starts)).toISOString() : null
    if (!presales.length && r.presale) presales.push({ name: 'Algemene verkoop', start: r.presale })
    else if (r.presale && !presales.some((p) => p.start === r.presale)) presales.push({ name: 'Algemene verkoop', start: r.presale })
    out.push({
      id: r.id, artist: r.artist, date: r.date, venue: r.venue || null, city: r.city || null,
      link: r.link || null, price: r.price || null, note: r.note || null, why: r.why || null, sale_start, presales
    })
  }
  return out
}

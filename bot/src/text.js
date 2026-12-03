// Teksten en datumopmaak. Puur, zonder WhatsApp of database, zodat ze te testen zijn.

const TZ = 'Europe/Amsterdam'

export function fmtDate(d) {
  // d: 'YYYY-MM-DD'
  const dt = new Date(d + 'T12:00:00Z')
  return new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).format(dt)
}

export function fmtDateTime(ts) {
  return new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(ts))
}

/** Lokaal uur in Amsterdam (0-23). */
export function localHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).format(now))
}

/** Datum 'YYYY-MM-DD' in Amsterdam. */
export function localDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)
}

export const RSVP_OPTIONS = ['Ik ga mee', 'Misschien', 'Ik kan kaarten halen', 'Ik ga niet']
export const BOUGHT_OPTIONS = ['Ja, ik heb kaarten', 'Nog niet', 'Niet gelukt / uitverkocht']

/** Zet poll-keuzes om naar een aanmelding. */
export function rsvpFromChoices(choices) {
  const set = new Set(choices)
  const can_buy = set.has('Ik kan kaarten halen')
  let status = null
  if (set.has('Ik ga mee') || can_buy) status = 'mee'
  else if (set.has('Misschien')) status = 'misschien'
  if (set.has('Ik ga niet') && !set.has('Ik ga mee')) status = 'niet'
  return { status, can_buy: can_buy && status !== 'niet' }
}

export function concertLine(c) {
  const where = [c.venue, c.city].filter(Boolean).join(', ')
  return `*${c.artist}*\n${fmtDate(c.date)}${where ? ' · ' + where : ''}`
}

export function saleLines(c) {
  const lines = []
  const presales = Array.isArray(c.presales) ? c.presales : []
  for (const p of presales) {
    if (p.start) lines.push(`• ${p.name}: ${fmtDateTime(p.start)}`)
  }
  if (!lines.length && c.sale_start) lines.push(`• Verkoop: ${fmtDateTime(c.sale_start)}`)
  return lines
}

/** Link naar de concertpagina. Met GROUP_KEY erin, zodat groepsleden direct binnenkomen. */
export function pageUrl(base, c, key = process.env.GROUP_KEY) {
  if (!base) return ''
  const root = base.replace(/\/$/, '')
  const path = `/c/${encodeURIComponent(c.id)}`
  return key ? `${root}/join?k=${encodeURIComponent(key)}&next=${encodeURIComponent(path)}` : root + path
}

export function announceText(c, base) {
  const parts = [`🎟️ Binnenkort in de verkoop`, concertLine(c)]
  const sales = saleLines(c)
  if (sales.length) parts.push(sales.join('\n'))
  if (c.price) parts.push(`Prijs: ${c.price}`)
  if (c.link) parts.push(c.link)
  parts.push('Stem hieronder of je mee wilt.' + (base ? ` Overzicht: ${pageUrl(base, c)}` : ''))
  return parts.join('\n\n')
}

export function addedText(c, base) {
  const parts = [`🎸 Op de lijst gezet`, concertLine(c)]
  const sales = saleLines(c)
  if (sales.length) parts.push(sales.join('\n'))
  parts.push('Wie gaat er mee?' + (base ? ` Overzicht: ${pageUrl(base, c)}` : ''))
  return parts.join('\n\n')
}

/** Melding op de verkoopdag; buyers = leden die "kan kaarten halen" stemden. */
export function saleDayText(c, buyers, goingCount, base) {
  const tag = buyers.map((m) => '@' + m.wa_jid.split('@')[0]).join(' ')
  const parts = [`⏰ Vandaag gaat ${c.artist} in de verkoop`]
  const sales = saleLines(c)
  if (sales.length) parts.push(sales.join('\n'))
  parts.push(`${goingCount} ${goingCount === 1 ? 'persoon wil' : 'mensen willen'} mee.` +
    (buyers.length ? ` ${tag}, jullie zouden kaarten kunnen halen.` : ' Wie haalt de kaarten?'))
  if (c.link) parts.push(c.link)
  parts.push('Laat via de poll weten of het gelukt is.' + (base ? ` Voor wie je kaarten hebt, vul je in op ${pageUrl(base, c)}` : ''))
  return parts.join('\n\n')
}

/** Reminder een week vooraf. tickets: [{holder_name, buyer_name, spare}] , going: [names zonder kaart] */
export function reminderText(c, tickets, noTicket, base) {
  const parts = [`📅 Over een week: ${c.artist}`, concertLine(c)]
  const holders = tickets.filter((t) => t.holder_name && !t.spare)
  if (holders.length) {
    parts.push('Kaartjes:\n' + holders.map((t) => `• ${t.holder_name}${t.buyer_name && t.buyer_name !== t.holder_name ? ` (gekocht door ${t.buyer_name})` : ''}`).join('\n'))
  } else {
    parts.push('Nog niemand heeft een kaartje geregistreerd.')
  }
  const spares = tickets.filter((t) => t.spare || !t.holder_name)
  if (spares.length) parts.push(`🔁 ${spares.length} kaartje${spares.length > 1 ? 's' : ''} over, wie wil er mee?`)
  if (noTicket.length) parts.push(`Wel aangemeld maar nog geen kaartje: ${noTicket.join(', ')}`)
  parts.push('Kun je toch niet? Zet je kaartje op "over" zodat iemand het kan overnemen.' + (base ? ` ${pageUrl(base, c)}` : ''))
  return parts.join('\n\n')
}

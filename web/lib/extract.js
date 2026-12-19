// Linkherkenning: haal een concert uit een webpagina.
// 1) gestructureerde data (schema.org Event in JSON-LD), 2) zo nodig Claude.

import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'

export const URL_RE = /https?:\/\/[^\s<>"')]+/gi

// Links die nooit een concertpagina zijn.
const SKIP_HOSTS = /(^|\.)(youtube\.com|youtu\.be|open\.spotify\.com|spotify\.link|instagram\.com|tiktok\.com|facebook\.com|x\.com|twitter\.com|maps\.google|goo\.gl|wa\.me|chat\.whatsapp\.com)$/i

export function findUrls(text) {
  return [...new Set((text || '').match(URL_RE) || [])]
    .map((u) => u.replace(/[.,;!?]+$/, ''))
    .filter((u) => { try { return !SKIP_HOSTS.test(new URL(u).hostname) } catch { return false } })
}

export async function fetchPage(url) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
    headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', 'accept-language': 'nl,en;q=0.8' }
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const html = (await res.text()).slice(0, 2_000_000)
  return { html, finalUrl: res.url || url }
}

const EVENT_TYPES = /^(Event|MusicEvent|Festival|ComedyEvent|TheaterEvent)$/

function* walk(node) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { for (const n of node) yield* walk(n); return }
  yield node
  if (node['@graph']) yield* walk(node['@graph'])
}

const first = (v) => (Array.isArray(v) ? v[0] : v)

export function eventsFromJsonLd(html) {
  const out = []
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let m
  while ((m = re.exec(html))) {
    let data
    try { data = JSON.parse(m[1].trim()) } catch { continue }
    for (const n of walk(data)) {
      const types = [].concat(n['@type'] || [])
      if (!types.some((t) => EVENT_TYPES.test(t))) continue
      const loc = first(n.location) || {}
      const offers = [].concat(n.offers || [])
      const performer = first(n.performer)
      const start = n.startDate ? String(n.startDate) : null
      const saleStart = offers.map((o) => o.availabilityStarts || o.validFrom).filter(Boolean).sort()[0] || null
      const prices = offers.map((o) => o.price ?? o.lowPrice).filter((p) => p != null && p !== '')
      out.push({
        artist: (performer?.name || n.name || '').trim(),
        title: (n.name || '').trim(),
        date: start ? start.slice(0, 10) : null,
        venue: loc.name || null,
        city: loc.address?.addressLocality || (typeof loc.address === 'string' ? loc.address : null),
        sale_start: saleStart,
        price: prices.length ? `€ ${prices[0]}` : null
      })
    }
  }
  return out.filter((e) => e.artist && e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
}

export function pageText(html) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''
  const og = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](og:title|og:description|description)["'][^>]+content=["']([^"']*)["']/gi)].map((x) => x[2])
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
  return [title.trim(), ...og, body].join('\n').slice(0, 20000)
}

const Extracted = z.object({
  is_concert: z.boolean().describe('true als de pagina over één concreet concert of optreden met een datum gaat'),
  artist: z.string(),
  date: z.string().describe('YYYY-MM-DD, leeg als onbekend'),
  venue: z.string(),
  city: z.string(),
  sale_start: z.string().describe('ISO 8601 met tijdzone van de eerste (pre)sale, leeg als onbekend'),
  price: z.string()
})

let client
export async function extractWithClaude(url, text, today) {
  if (!process.env.ANTHROPIC_API_KEY) return null
  client ??= new Anthropic()
  const res = await client.messages.parse({
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: zodOutputFormat(Extracted) },
    system: 'Je haalt concertgegevens uit webpagina-tekst. Verzin niets: laat velden leeg als ze niet op de pagina staan. Tijden in Europe/Amsterdam.',
    messages: [{ role: 'user', content: `Vandaag is ${today}. URL: ${url}\n\nPaginatekst:\n${text}` }]
  })
  if (res.stop_reason === 'refusal') return null
  const p = res.parsed_output
  if (!p || !p.is_concert || !p.artist || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return null
  return { artist: p.artist, date: p.date, venue: p.venue || null, city: p.city || null, sale_start: p.sale_start || null, price: p.price || null }
}

export function slug(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
}

/** URL -> concert of null. */
export async function extractConcert(url, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const { html, finalUrl } = await fetchPage(url)
  const events = eventsFromJsonLd(html).filter((e) => e.date >= today)
  let ev = events[0] || null
  if (!ev) ev = await extractWithClaude(finalUrl, pageText(html), today)
  if (!ev) return null
  return { ...ev, id: `${slug(ev.artist)}-${ev.date}`, link: url }
}

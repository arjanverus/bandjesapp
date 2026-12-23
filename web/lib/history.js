// Eerder bezochte concerten: uit setlist.fm (account of zoeken) en uit de app zelf.
import { sql } from './db'
import { norm } from './favorites'
import { today } from './format'

const API = process.env.SETLISTFM_API_BASE || 'https://api.setlist.fm/rest/1.0'
export const hasSetlistKey = () => !!process.env.SETLISTFM_API_KEY
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

/** Sleutel per show: zelfde artiest op dezelfde dag = zelfde concert (zo vinden we "samen gezien"). */
export const showKey = (artist, date) => `${norm(artist)}|${String(date).slice(0, 10)}`

let ready = false
export async function ensureHistory() {
  if (ready) return
  await sql`create table if not exists attended (
    member_id int not null references members(id) on delete cascade,
    key text not null,
    artist text not null,
    date date not null,
    venue text,
    city text,
    country text,
    setlist_id text,
    url text,
    source text not null,           -- 'setlistfm' | 'zoek' | 'app'
    concert_id text,
    created_at timestamptz not null default now(),
    primary key (member_id, key))`
  await sql`alter table members add column if not exists setlistfm_user text`
  await sql`alter table members add column if not exists setlistfm_synced_at timestamptz`
  await sql`alter table attended add column if not exists rating int`
  await sql`alter table attended add column if not exists review text`
  await sql`alter table attended add column if not exists rated_at timestamptz`
  ready = true
}

async function api(path) {
  const res = await fetch(API + path, {
    headers: { 'x-api-key': process.env.SETLISTFM_API_KEY, accept: 'application/json', 'accept-language': 'en' },
    cache: 'no-store'
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`setlist.fm gaf ${res.status}`)
  return res.json()
}

export function fromSetlist(s) {
  const [d, m, y] = String(s.eventDate || '').split('-')
  return {
    artist: s.artist?.name, date: `${y}-${m}-${d}`, venue: s.venue?.name || null,
    city: s.venue?.city?.name || null, country: s.venue?.city?.country?.code || null,
    setlist_id: s.id || null, url: s.url || null
  }
}

export async function saveAttended(memberId, a, source, concertId = null) {
  if (!a.artist || !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) return false
  await sql`
    insert into attended (member_id, key, artist, date, venue, city, country, setlist_id, url, source, concert_id)
    values (${memberId}, ${showKey(a.artist, a.date)}, ${a.artist}, ${a.date}, ${a.venue}, ${a.city}, ${a.country || null}, ${a.setlist_id || null}, ${a.url || null}, ${source}, ${concertId})
    on conflict (member_id, key) do update set
      venue = coalesce(attended.venue, excluded.venue), city = coalesce(attended.city, excluded.city),
      setlist_id = coalesce(attended.setlist_id, excluded.setlist_id), url = coalesce(attended.url, excluded.url)`
  return true
}

/** Alle "I was there"-concerten van een setlist.fm-gebruiker ophalen. */
export async function syncSetlistUser(memberId, user) {
  await ensureHistory()
  let page = 1, total = Infinity, n = 0
  while ((page - 1) * 20 < total && page <= 50) {
    const data = await api(`/user/${encodeURIComponent(user)}/attended?p=${page}`)
    if (!data) { if (page === 1) throw new Error(`Gebruiker "${user}" niet gevonden op setlist.fm.`); break }
    total = data.total ?? 0
    for (const s of data.setlist || []) if (await saveAttended(memberId, fromSetlist(s), 'setlistfm')) n++
    page++
    await pause(600) // setlist.fm staat max. 2 verzoeken per seconde toe
  }
  await sql`update members set setlistfm_user = ${user}, setlistfm_synced_at = now() where id = ${memberId}`
  return n
}

/** Shows zoeken op setlist.fm (artiest, optioneel jaar en stad). */
export async function searchShows({ artist, year, city }) {
  if (!hasSetlistKey() || !artist) return []
  const q = new URLSearchParams({ artistName: artist, p: '1' })
  if (year) q.set('year', year)
  if (city) q.set('cityName', city)
  const data = await api(`/search/setlists?${q}`)
  return (data?.setlist || []).map(fromSetlist).filter((s) => s.date <= today())
}

/** Concerten uit de app waar je een kaartje voor had (of "Ik ga!" zei) en die voorbij zijn. */
export async function syncAppConcerts(memberId = null) {
  await ensureHistory()
  const rows = await sql`
    select distinct t.holder_id as member_id, c.id, c.artist, c.date::text as date, c.venue, c.city
    from tickets t join concerts c on c.id = t.concert_id
    where not t.spare and t.holder_id is not null and c.date < ${today()}
      ${memberId ? sql`and t.holder_id = ${memberId}` : sql``}`
  for (const r of rows) await saveAttended(r.member_id, r, 'app', r.id)
  return rows.length
}

/** Dagelijks: setlist.fm-accounts opnieuw ophalen en app-concerten bijwerken. */
export async function dailyHistory() {
  await ensureHistory()
  const app = await syncAppConcerts()
  let synced = 0
  if (hasSetlistKey()) {
    const users = await sql`select id, setlistfm_user from members where setlistfm_user is not null and not opted_out`
    for (const u of users) {
      try { await syncSetlistUser(u.id, u.setlistfm_user); synced++ } catch (e) { console.error('setlist.fm sync', u.setlistfm_user, e.message) }
    }
  }
  return { app, synced }
}

/** Statistieken voor de Ik-pagina. */
export async function historyStats(memberId) {
  await ensureHistory()
  const [{ total, first }] = await sql`select count(*)::int as total, min(date) as first from attended where member_id = ${memberId}`
  const top = await sql`
    select min(artist) as artist, count(*)::int as n from attended where member_id = ${memberId}
    group by split_part(key, '|', 1) order by n desc, min(artist) limit 8`
  const together = await sql`
    select m.id, m.name, count(*)::int as n from attended a
    join attended b on b.key = a.key and b.member_id <> a.member_id
    join members m on m.id = b.member_id
    where a.member_id = ${memberId} group by m.id, m.name order by n desc, m.name limit 8`
  return { total, first, top, together }
}

/** Beste cijfer per artiest binnen de groep: Map(artiest-norm -> { rating, name, n }). */
export async function groupRatings() {
  await ensureHistory()
  const rows = await sql`
    select split_part(a.key, '|', 1) as k, a.rating, m.name from attended a join members m on m.id = a.member_id
    where a.rating is not null order by a.rating desc, a.rated_at desc`
  const map = new Map()
  for (const r of rows) {
    if (!map.has(r.k)) map.set(r.k, { rating: r.rating, name: r.name, n: 0, sum: 0 })
    const x = map.get(r.k); x.n++; x.sum += r.rating
  }
  return map
}

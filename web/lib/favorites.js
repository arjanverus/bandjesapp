// Favoriete artiesten per lid: matchen met concerten en persoonlijke meldingen.
import { sql } from './db'
import { push, concertUrl } from './push'
import { fmtDate, today } from './format'

/** "The War On Drugs" -> "war on drugs", "Sigur Rós" -> "sigur ros" */
export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.'’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '')
}

/** Telt de favoriet mee voor deze artiestnaam? Ook "Editors + support" of "Nick Cave & The Bad Seeds" -> "nick cave". */
export function matches(artist, fav) {
  const a = ` ${norm(artist)} `
  const f = norm(fav)
  return f.length > 1 && a.includes(` ${f} `)
}

let ready = false
export async function ensureFavorites() {
  if (ready) return
  await sql`create table if not exists favorites (
    member_id int not null references members(id) on delete cascade,
    artist text not null,
    norm text not null,
    created_at timestamptz not null default now(),
    primary key (member_id, norm))`
  await sql`alter table concerts add column if not exists fav_checked_at timestamptz`
  ready = true
}

export async function allFavorites() {
  await ensureFavorites()
  return sql`select f.member_id, f.artist, m.name from favorites f join members m on m.id = f.member_id where not m.opted_out order by lower(f.artist)`
}

/** Leden (met naam) die deze artiest als favoriet hebben. */
export function fansOf(artist, favs) {
  const seen = new Map()
  for (const f of favs) if (matches(artist, f.artist)) seen.set(f.member_id, f.name)
  return [...seen].map(([id, name]) => ({ id, name }))
}

/**
 * Nieuwe concerten (nog niet bekeken) langs de favorieten halen en fans een eigen melding sturen.
 * Wordt aangeroepen na een import, na het toevoegen van een concert en in de dagelijkse run.
 */
export async function notifyFavorites({ except } = {}) {
  await ensureFavorites()
  const fresh = await sql`select * from concerts where fav_checked_at is null and not hidden and date >= ${today()} order by date`
  if (!fresh.length) return { checked: 0, sent: 0 }
  const favs = await allFavorites()
  let sent = 0
  for (const c of fresh) {
    const fans = fansOf(c.artist, favs).filter((f) => f.id !== except)
    if (fans.length) {
      const r = await push(fans.map((f) => f.id), {
        title: `⭐ ${c.artist} komt eraan!`,
        body: `${fmtDate(c.date)}${c.venue ? ' · ' + c.venue : ''}. Eén van je favorieten. Ga je?`,
        url: concertUrl(c.id), tag: `fav-${c.id}`
      })
      sent += r.sent || 0
    }
  }
  await sql`update concerts set fav_checked_at = now() where id in ${sql(fresh.map((c) => c.id))}`
  return { checked: fresh.length, sent }
}

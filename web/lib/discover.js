// Ontdek: elke week 5 artiesten die lijken op de favorieten van de groep (aangeleverd door de Concertradar).
import { sql } from './db'
import { norm } from './favorites'

let ready = false
export async function ensureDiscover() {
  if (ready) return
  await sql`create table if not exists discover (
    id serial primary key,
    week date not null,
    artist text not null,
    norm text not null,
    because text,
    link text,
    created_at timestamptz not null default now(),
    unique (week, norm))`
  await sql`create table if not exists discover_weeks (week date primary key, notified_at timestamptz)`
  ready = true
}

export async function latestDiscover() {
  await ensureDiscover()
  const [w] = await sql`select max(week)::text as week from discover`
  if (!w?.week) return { week: null, items: [] }
  const items = await sql`select * from discover where week = ${w.week} order by id`
  return { week: w.week, items }
}

export async function saveDiscover(week, list) {
  await ensureDiscover()
  const rows = list.map((x) => ({ artist: String(x.artist || '').trim().slice(0, 80), because: String(x.because || x.why || '').trim().slice(0, 160) || null, link: /^https:\/\//.test(x.link || '') ? String(x.link).slice(0, 300) : null }))
    .filter((x) => norm(x.artist).length > 1).slice(0, 10)
  await sql.begin(async (tx) => {
    await tx`delete from discover where week = ${week}`
    for (const r of rows) await tx`insert into discover (week, artist, norm, because, link) values (${week}, ${r.artist}, ${norm(r.artist)}, ${r.because}, ${r.link}) on conflict do nothing`
  })
  return rows.length
}

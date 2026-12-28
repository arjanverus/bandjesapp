// Pushmeldingen via Web Push (werkt op iPhone als de app op het beginscherm staat, iOS 16.4+).
import webpush from 'web-push'
import { sql } from './db'

let ready = false
function setup() {
  if (ready) return true
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:bandjesapp@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  ready = true
  return true
}

/** Soorten meldingen; iedereen kan ze per soort uitzetten (members.notify_off). */
export const KINDS = [
  ['presale', '🎟️ Binnenkort in de verkoop', 'Een presale of voorverkoop start binnen 7 dagen'],
  ['verkoopdag', '⏰ Verkoopdag', 'Vandaag start de verkoop en er zijn nog geen kaartjes'],
  ['reminder', '📅 Week van tevoren', 'Herinnering een week voor een concert waar je heen gaat'],
  ['kaartjes', '🎫 Kaartjes', 'Kaartjes gekocht, over of overgenomen'],
  ['favoriet', '⭐ Favorieten', 'Nieuw concert van een van jouw favorieten'],
  ['radar', '📡 Dagelijkse radar', 'Eén samenvatting per dag als de radar nieuwe concerten vond'],
  ['nieuw', '🎸 Door de groep toegevoegd', 'Iemand zette zelf een concert op de lijst'],
  ['review', '⭐ Hoe was het?', 'De dag na een concert: geef je cijfer'],
  ['concertdag', '🎉 Concertdag', 'Op de dag zelf, en als iemand een afspreekplek voorstelt'],
  ['ontdek', '🎧 Ontdek', 'Elke week 5 artiesten die lijken op de favorieten van de groep'],
]
const TAG_KIND = { announce: 'presale', sale: 'verkoopdag', remind: 'reminder', spare: 'kaartjes', tickets: 'kaartjes', take: 'kaartjes', fav: 'favoriet', radar: 'radar', new: 'nieuw', review: 'review', day: 'concertdag', meet: 'concertdag', ontdek: 'ontdek' }
export const kindOf = (payload) => payload.kind || TAG_KIND[String(payload.tag || '').split('-')[0]] || null

let schemaChecked = false
export async function ensurePushTable() {
  if (schemaChecked) return
  await sql`create table if not exists push_subscriptions (
    endpoint text primary key,
    member_id int not null references members(id) on delete cascade,
    keys jsonb not null,
    created_at timestamptz not null default now())`
  await sql`alter table members add column if not exists notify_off text[] not null default '{}'`
  // Logboek: per melding wie hem kreeg (alleen voor de beheerder, ouder dan 90 dagen wordt opgeruimd).
  await sql`create table if not exists push_log (
    id serial primary key,
    at timestamptz not null default now(),
    kind text, tag text, title text, body text, url text,
    target text,             -- 'all' of 'leden'
    sent int not null default 0,
    people jsonb not null default '[]')`
  schemaChecked = true
}

/**
 * Stuur een melding.
 * to: 'all' of een lijst member-id's. except: member-id die niets krijgt (meestal jijzelf).
 * payload: { title, body, url, tag }
 */
export async function push(to, payload, { except } = {}) {
  if (!setup()) return { sent: 0, skipped: 'geen VAPID-sleutels' }
  await ensurePushTable()
  if (Array.isArray(to) && to.length === 0) return { sent: 0 }
  const subs = to === 'all'
    ? await sql`select s.endpoint, s.keys, s.member_id, m.notify_off from push_subscriptions s join members m on m.id = s.member_id where not m.opted_out`
    : await sql`select s.endpoint, s.keys, s.member_id, m.notify_off from push_subscriptions s join members m on m.id = s.member_id where s.member_id in ${sql(to)} and not m.opted_out`
  let sent = 0
  const kind = kindOf(payload)
  const per = new Map() // member_id -> { ok, fail, gone, off, self }
  const tally = (id, k) => { const r = per.get(id) || { ok: 0, fail: 0, gone: 0, off: 0, self: 0 }; r[k]++; per.set(id, r) }
  await Promise.all(subs.map(async (s) => {
    if (s.member_id === except) return tally(s.member_id, 'self')
    if (kind && (s.notify_off || []).includes(kind)) return tally(s.member_id, 'off')
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), {
        TTL: 60 * 60 * 24,
        // Zonder 'high' mag Apple (APNs) de melding uitstellen tot de telefoon toch al wakker is: ze bleven hangen tot iemand de app opende.
        urgency: 'high'
      })
      sent++; tally(s.member_id, 'ok')
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { tally(s.member_id, 'gone'); await sql`delete from push_subscriptions where endpoint = ${s.endpoint}` }
      else { tally(s.member_id, 'fail'); console.error('push mislukt', e.statusCode ?? e.message, e.body ?? '') }
    }
  }))
  await logPush(to, payload, kind, sent, per, except).catch((e) => console.error('pushlog mislukt', e.message))
  return { sent }
}

async function logPush(to, payload, kind, sent, per, except) {
  // Wie de melding had moeten krijgen maar geen meldingen aan heeft, komt er ook in.
  const ids = to === 'all'
    ? (await sql`select id from members where claimed_at is not null and not opted_out`).map((m) => m.id)
    : to
  const all = [...new Set([...ids, ...per.keys()])]
  const names = new Map(all.length ? (await sql`select id, name from members where id in ${sql(all)}`).map((m) => [m.id, m.name]) : [])
  const people = all.filter((id) => id !== except).map((id) => {
    const r = per.get(id)
    const status = !r ? 'geen' : r.ok ? 'ok' : r.off ? 'uit' : r.gone ? 'verlopen' : r.fail ? 'mislukt' : 'geen'
    return { id, name: names.get(id) || `#${id}`, status, devices: r?.ok || 0 }
  }).sort((a, b) => a.name.localeCompare(b.name))
  await sql`insert into push_log (kind, tag, title, body, url, target, sent, people)
    values (${kind}, ${payload.tag || null}, ${payload.title || null}, ${payload.body || null}, ${payload.url || null}, ${to === 'all' ? 'all' : 'leden'}, ${sent}, ${sql.json(people)})`
  await sql`delete from push_log where at < now() - interval '90 days'`
}

export const concertUrl = (id) => `/c/${encodeURIComponent(id)}`

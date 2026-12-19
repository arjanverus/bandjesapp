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

let schemaChecked = false
export async function ensurePushTable() {
  if (schemaChecked) return
  await sql`create table if not exists push_subscriptions (
    endpoint text primary key,
    member_id int not null references members(id) on delete cascade,
    keys jsonb not null,
    created_at timestamptz not null default now())`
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
    ? await sql`select * from push_subscriptions s join members m on m.id = s.member_id where not m.opted_out`
    : await sql`select * from push_subscriptions s join members m on m.id = s.member_id where s.member_id in ${sql(to)} and not m.opted_out`
  let sent = 0
  await Promise.all(subs.filter((s) => s.member_id !== except).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 60 * 60 * 24 })
      sent++
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await sql`delete from push_subscriptions where endpoint = ${s.endpoint}`
      else console.error('push mislukt', e.statusCode ?? e.message, e.body ?? '')
    }
  }))
  return { sent }
}

export const concertUrl = (id) => `/c/${encodeURIComponent(id)}`

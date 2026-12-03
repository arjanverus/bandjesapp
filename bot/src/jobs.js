// Geplande taken: presale-melding, verkoopdag, reminder, outbox.
// `wa` is een klein object met sendText(text, mentions) en sendPoll(concert, kind).

import { sql } from './db.js'
import { announceText, saleDayText, reminderText, localHour } from './text.js'

const ANNOUNCE_DAYS = Number(process.env.ANNOUNCE_DAYS || 7)
const REMINDER_DAYS = Number(process.env.REMINDER_DAYS || 7)
const QUIET_FROM = 22 // geen berichten tussen 22:00 en 09:00
const QUIET_TO = 9

export function isQuiet(now = new Date()) {
  const h = localHour(now)
  return h >= QUIET_FROM || h < QUIET_TO
}

/** Concerten waarvan de (pre)sale binnen 7 dagen begint en die nog niet gemeld zijn. */
export async function dueAnnouncements(now = new Date()) {
  return sql`
    select * from concerts
    where not hidden and announced_at is null
      and sale_start is not null
      and sale_start > ${now} and sale_start <= ${now}::timestamptz + make_interval(days => ${ANNOUNCE_DAYS})
      and date >= (${now}::timestamptz at time zone 'Europe/Amsterdam')::date
    order by sale_start
    limit 2` // hooguit 2 per ronde, zodat de groep niet ontploft
}

/** Verkoopdag: vanaf 09:00 op de dag zelf (of eerder als de sale eerder start), alleen als er mensen mee willen. */
export async function dueSaleDays(now = new Date()) {
  return sql`
    select c.*, (select count(*)::int from rsvps r where r.concert_id = c.id and r.status = 'mee') as going
    from concerts c
    where not c.hidden and c.saleday_at is null and c.sale_start is not null
      and (c.sale_start at time zone 'Europe/Amsterdam')::date = (${now}::timestamptz at time zone 'Europe/Amsterdam')::date
      and c.sale_start - interval '2 hours' <= ${now}
      and exists (select 1 from rsvps r where r.concert_id = c.id and r.status = 'mee')
      and not exists (select 1 from tickets t where t.concert_id = c.id)`
}

/** Reminder X dagen voor het concert, als er kaartjes of aanmeldingen zijn. */
export async function dueReminders(now = new Date()) {
  return sql`
    select c.* from concerts c
    where not c.hidden and c.reminder_at is null
      and c.date - ${REMINDER_DAYS}::int <= (${now}::timestamptz at time zone 'Europe/Amsterdam')::date
      and c.date >= (${now}::timestamptz at time zone 'Europe/Amsterdam')::date
      and (exists (select 1 from tickets t where t.concert_id = c.id)
           or exists (select 1 from rsvps r where r.concert_id = c.id and r.status = 'mee'))`
}

export async function runJobs(wa, { webUrl, now = new Date(), log = console.log } = {}) {
  if (isQuiet(now)) return { quiet: true }
  const done = { outbox: 0, announced: 0, saleday: 0, reminders: 0 }

  for (const o of await sql`select * from outbox where sent_at is null order by id limit 5`) {
    await wa.sendText(o.text, o.mentions || [])
    await sql`update outbox set sent_at = now() where id = ${o.id}`
    done.outbox++
  }

  for (const c of await dueAnnouncements(now)) {
    await wa.sendText(announceText(c, webUrl))
    await wa.sendPoll(c, 'rsvp')
    await sql`update concerts set announced_at = now() where id = ${c.id}`
    log(`melding verstuurd: ${c.id}`)
    done.announced++
  }

  for (const c of await dueSaleDays(now)) {
    const buyers = await sql`
      select m.* from rsvps r join members m on m.id = r.member_id
      where r.concert_id = ${c.id} and r.can_buy and m.wa_jid is not null and not m.opted_out`
    await wa.sendText(saleDayText(c, buyers, c.going, webUrl), buyers.map((m) => m.wa_jid))
    await wa.sendPoll(c, 'bought')
    await sql`update concerts set saleday_at = now() where id = ${c.id}`
    log(`verkoopdag-melding verstuurd: ${c.id}`)
    done.saleday++
  }

  for (const c of await dueReminders(now)) {
    const tickets = await sql`
      select t.*, h.name as holder_name, b.name as buyer_name
      from tickets t left join members h on h.id = t.holder_id join members b on b.id = t.buyer_id
      where t.concert_id = ${c.id} order by h.name`
    const noTicket = await sql`
      select m.name from rsvps r join members m on m.id = r.member_id
      where r.concert_id = ${c.id} and r.status = 'mee'
        and not exists (select 1 from tickets t where t.concert_id = r.concert_id and t.holder_id = r.member_id and not t.spare)
      order by m.name`
    await wa.sendText(reminderText(c, tickets, noTicket.map((x) => x.name), webUrl))
    await sql`update concerts set reminder_at = now() where id = ${c.id}`
    log(`reminder verstuurd: ${c.id}`)
    done.reminders++
  }
  return done
}

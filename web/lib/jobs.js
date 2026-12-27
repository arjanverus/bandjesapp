// Dagelijkse meldingen: presale 7 dagen vooraf, verkoopdag, reminder een week voor het concert.
// Draait via Vercel Cron (zie vercel.json) op /api/cron, rond 09:00 Nederlandse tijd.
import { sql } from './db'
import { push, concertUrl } from './push'
import { fmtDate, fmtDateTime } from './format'
import { notifyFavorites } from './favorites'
import { dailyHistory } from './history'
import { ensureGuests } from './guests'
import { ensureConcertDay, goingIds, currentMeetup } from './concertday'

const ANNOUNCE_DAYS = Number(process.env.ANNOUNCE_DAYS || 7)
const REMINDER_DAYS = Number(process.env.REMINDER_DAYS || 7)
const day = (now) => sql`(${now}::timestamptz at time zone 'Europe/Amsterdam')::date`

function firstSale(c) {
  const ps = (Array.isArray(c.presales) ? c.presales : []).filter((p) => p.start).sort((a, b) => new Date(a.start) - new Date(b.start))
  return ps[0] || (c.sale_start ? { name: 'Verkoop', start: c.sale_start } : null)
}

export async function runDaily({ now = new Date(), send = push } = {}) {
  const done = { announced: 0, saleday: 0, reminders: 0 }
  await ensureGuests()

  // 1. Binnenkort in de verkoop (nog niet gemeld, (pre)sale binnen 7 dagen).
  const soon = await sql`
    select * from concerts
    where not hidden and announced_at is null and sale_start is not null
      and sale_start > ${now} and sale_start <= ${now}::timestamptz + make_interval(days => ${ANNOUNCE_DAYS})
      and date >= ${day(now)}
    order by sale_start`
  if (soon.length === 1) {
    const c = soon[0]
    const s = firstSale(c)
    await send('all', {
      title: `🎟️ ${c.artist} binnenkort in de verkoop`,
      body: `${fmtDate(c.date)}${c.venue ? ' · ' + c.venue : ''}. ${s.name}: ${fmtDateTime(s.start)}. Ga je mee?`,
      url: concertUrl(c.id), tag: `announce-${c.id}`
    })
  } else if (soon.length > 1) {
    await send('all', {
      title: `🎟️ ${soon.length} concerten binnenkort in de verkoop`,
      body: soon.map((c) => `${c.artist} (${fmtDateTime(firstSale(c).start)})`).join(', ') + '. Wie gaat er mee?',
      url: '/', tag: 'announce'
    })
  }
  if (soon.length) {
    await sql`update concerts set announced_at = now() where id in ${sql(soon.map((c) => c.id))}`
    done.announced = soon.length
  }

  // 2. Verkoopdag: vandaag start de verkoop, er willen mensen mee en er zijn nog geen kaartjes.
  const today = await sql`
    select * from concerts c
    where not c.hidden and c.saleday_at is null and c.sale_start is not null
      and (c.sale_start at time zone 'Europe/Amsterdam')::date = ${day(now)}
      and exists (select 1 from rsvps r where r.concert_id = c.id and r.status = 'mee')
      and not exists (select 1 from tickets t where t.concert_id = c.id)`
  for (const c of today) {
    const going = await sql`select member_id, can_buy, guests from rsvps where concert_id = ${c.id} and status = 'mee'`
    const need = going.reduce((n, r) => n + 1 + (r.guests || 0), 0)
    const buyers = going.filter((r) => r.can_buy).map((r) => r.member_id)
    const others = going.filter((r) => !r.can_buy).map((r) => r.member_id)
    const when = fmtDateTime(c.sale_start)
    await send(buyers, {
      title: `⏰ Vandaag kaarten voor ${c.artist}`,
      body: `De verkoop start ${when}. ${going.length} ${going.length === 1 ? 'persoon wil' : 'mensen willen'} mee${need > going.length ? `, met gasten ${need} kaartjes nodig` : ''}. Jij zou kaarten kunnen halen. Laat in de app weten of het gelukt is.`,
      url: concertUrl(c.id), tag: `sale-${c.id}`
    })
    await send(others, {
      title: `⏰ Vandaag verkoop ${c.artist}`,
      body: buyers.length ? `De verkoop start ${when}. Er is iemand die kaarten gaat halen.` : `De verkoop start ${when}. Nog niemand haalt kaarten, kun jij het?`,
      url: concertUrl(c.id), tag: `sale-${c.id}`
    })
    await sql`update concerts set saleday_at = now() where id = ${c.id}`
    done.saleday++
  }

  // 3. Reminder een week voor het concert.
  const remind = await sql`
    select c.*, (c.date - ${day(now)})::int as days_left from concerts c
    where not c.hidden and c.reminder_at is null
      and c.date - ${REMINDER_DAYS}::int <= ${day(now)} and c.date >= ${day(now)}
      and (exists (select 1 from tickets t where t.concert_id = c.id)
           or exists (select 1 from rsvps r where r.concert_id = c.id and r.status = 'mee'))`
  for (const c of remind) {
    if (c.days_left === 0) { await sql`update concerts set reminder_at = now() where id = ${c.id}`; continue } // vandaag: dat doet Concertdag
    const tickets = await sql`
      select t.*, h.name as holder_name from tickets t left join members h on h.id = t.holder_id
      where t.concert_id = ${c.id} order by h.name`
    const holders = tickets.filter((t) => t.holder_name && !t.spare)
      .map((t) => (t.guest ? { ...t, holder_name: `gast van ${t.holder_name}` } : t))
    const spare = tickets.length - holders.length
    const rs = await sql`select member_id from rsvps where concert_id = ${c.id} and status in ('mee', 'misschien')`
    const people = [...new Set([...holders.map((t) => t.holder_id), ...rs.map((r) => r.member_id)])]
    await send(people, {
      title: `📅 ${c.days_left >= 7 ? 'Over een week' : c.days_left === 1 ? 'Morgen' : `Over ${c.days_left} dagen`}: ${c.artist}`,
      body: `${fmtDate(c.date)}${c.venue ? ' · ' + c.venue : ''}. ` +
        (holders.length ? `Kaartjes: ${holders.map((t) => t.holder_name).join(', ')}.` : 'Nog niemand heeft een kaartje geregistreerd.') +
        (spare ? ` ${spare} kaartje${spare > 1 ? 's' : ''} over!` : ''),
      url: concertUrl(c.id), tag: `remind-${c.id}`
    })
    if (spare) {
      const rest = (await sql`select id from members where not opted_out`).map((m) => m.id).filter((id) => !people.includes(id))
      await send(rest, {
        title: `🔁 Kaartje over voor ${c.artist}`,
        body: `${fmtDate(c.date)}. Wie wil er mee?`, url: concertUrl(c.id), tag: `spare-${c.id}`
      })
    }
    await sql`update concerts set reminder_at = now() where id = ${c.id}`
    done.reminders++
  }
  // 4a. Concertdag: 's ochtends een seintje voor wie vanavond gaat.
  await ensureConcertDay()
  done.concertday = 0
  for (const c of await sql`select * from concerts where not hidden and day_notified_at is null and date = ${day(now)}`) {
    const who = await goingIds(c.id)
    if (who.length) {
      const meet = await currentMeetup(c.id)
      await send(who, {
        title: `🎉 Vanavond: ${c.artist}`,
        body: meet ? `Afspreken bij ${meet.place}${meet.at ? ` om ${meet.at}` : ''}. Ben je erbij?` : `${c.venue || ''}${c.doors ? `, deuren ${c.doors}` : ''}. Spreek af waar jullie elkaar zien.`.replace(/^, /, ''),
        url: concertUrl(c.id) + '#dag', tag: `day-${c.id}`
      })
      done.concertday++
    }
    await sql`update concerts set day_notified_at = now() where id = ${c.id}`
  }

  // 4b. De dag na een concert: "Hoe was het?" voor wie er was.
  await sql`alter table concerts add column if not exists review_asked_at timestamptz`
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000)
  const done_shows = await sql`select * from concerts c where c.review_asked_at is null and c.date = ${day(yesterday)}::date`
  done.reviews = 0
  for (const c of done_shows) {
    const who = await sql`
      select distinct member_id from (
        select holder_id as member_id from tickets where concert_id = ${c.id} and not spare and not guest and holder_id is not null
        union select member_id from rsvps where concert_id = ${c.id} and status = 'mee') x`
    if (who.length) {
      await send(who.map((w) => w.member_id), {
        title: `🤘 Hoe was ${c.artist}?`,
        body: 'Geef je cijfer en lees wat de rest ervan vond.',
        url: concertUrl(c.id), tag: `review-${c.id}`
      })
      done.reviews++
    }
    await sql`update concerts set review_asked_at = now() where id = ${c.id}`
  }

  // 5. Nieuwe concerten van iemands favoriete artiest.
  done.favorites = (await notifyFavorites()).sent

  // 6. Concerthistorie: setlist.fm-accounts en voorbije app-concerten.
  done.history = await dailyHistory().catch((e) => ({ error: e.message }))

  return done
}

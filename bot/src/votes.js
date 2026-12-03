// Pollstemmen verwerken en links omzetten naar concerten.

import { sql, upsertMember } from './db.js'
import { rsvpFromChoices, addedText, pageUrl } from './text.js'
import { findUrls, extractConcert } from './extract.js'

/** Sla een stem op. choices = namen van de gekozen opties (leeg = stem ingetrokken). */
export async function applyVote({ poll, member, choices, wa, webUrl }) {
  if (!poll.concert_id || !member) return
  if (poll.kind === 'rsvp') {
    const { status, can_buy } = rsvpFromChoices(choices)
    if (!status) {
      await sql`delete from rsvps where concert_id = ${poll.concert_id} and member_id = ${member.id}`
      return
    }
    await sql`
      insert into rsvps (concert_id, member_id, status, can_buy) values (${poll.concert_id}, ${member.id}, ${status}, ${can_buy})
      on conflict (concert_id, member_id) do update set status = excluded.status, can_buy = excluded.can_buy, updated_at = now()`
  } else if (poll.kind === 'bought') {
    const [c] = await sql`select * from concerts where id = ${poll.concert_id}`
    if (choices.includes('Ja, ik heb kaarten')) {
      const [{ n }] = await sql`select count(*)::int as n from tickets where concert_id = ${poll.concert_id} and buyer_id = ${member.id}`
      if (n === 0) {
        // Standaard: één kaartje voor de koper zelf. De rest vult de koper in op de webpagina.
        await sql`insert into tickets (concert_id, buyer_id, holder_id) values (${poll.concert_id}, ${member.id}, ${member.id})`
        await sql`
          insert into rsvps (concert_id, member_id, status) values (${poll.concert_id}, ${member.id}, 'mee')
          on conflict (concert_id, member_id) do update set status = 'mee', updated_at = now()`
        await wa.sendText(`Top ${member.name}! 🎉 Geef even aan voor wie je kaarten hebt gekocht${webUrl ? `: ${pageUrl(webUrl, c)}` : '.'}`)
      }
    } else if (choices.includes('Niet gelukt / uitverkocht')) {
      await wa.sendText(`Balen, ${member.name} kon geen kaarten krijgen voor ${c.artist}. Heeft iemand anders meer geluk?`)
    }
  }
}

/** Verwerk een groepsbericht met links. Retourneert de toegevoegde concerten. */
export async function handleLinks({ text, sender, wa, webUrl, log = console.log }) {
  const added = []
  for (const url of findUrls(text)) {
    const [seen] = await sql`select 1 from seen_links where url = ${url}
      union select 1 from concerts where link = ${url}`
    if (seen) continue
    let c = null
    try {
      c = await extractConcert(url)
    } catch (e) {
      log(`link niet te lezen: ${url} (${e.message})`)
    }
    if (!c) {
      await sql`insert into seen_links (url) values (${url}) on conflict do nothing`
      continue
    }
    const [existing] = await sql`select * from concerts where id = ${c.id}`
    if (existing) {
      await sql`insert into seen_links (url, concert_id) values (${url}, ${c.id}) on conflict do nothing`
      await wa.sendText(`Die staat al op de lijst: *${existing.artist}* (${existing.date}). Stem in de poll of op de webpagina.`)
      continue
    }
    const member = sender ? await upsertMember(sender) : null
    const presales = c.sale_start ? [{ name: 'Verkoop', start: c.sale_start }] : []
    const [row] = await sql`
      insert into concerts (id, artist, date, venue, city, link, price, source, sale_start, presales, added_by, announced_at)
      values (${c.id}, ${c.artist}, ${c.date}, ${c.venue}, ${c.city}, ${c.link}, ${c.price}, 'link',
              ${c.sale_start}, ${sql.json(presales)}, ${member?.id ?? null}, now())
      returning *`
    await sql`insert into seen_links (url, concert_id) values (${url}, ${c.id}) on conflict do nothing`
    await wa.sendText(addedText(row, webUrl))
    await wa.sendPoll(row, 'rsvp')
    log(`concert toegevoegd via link: ${row.id}`)
    added.push(row)
  }
  return added
}

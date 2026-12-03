import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { sql, upsertMember } from '../src/db.js'
import { runJobs, isQuiet } from '../src/jobs.js'
import { applyVote } from '../src/votes.js'
import { rsvpFromChoices, reminderText } from '../src/text.js'
import { eventsFromJsonLd, findUrls } from '../src/extract.js'

function fakeWa() {
  const sent = []
  return {
    sent,
    async sendText(text, mentions = []) { sent.push({ text, mentions }) },
    async sendPoll(c, kind) { sent.push({ poll: kind, concert: c.id }) }
  }
}

// woensdag 2 dec 2026, 12:00 in Amsterdam
const NOW = new Date('2026-12-02T11:00:00Z')

before(async () => {
  await sql`truncate concerts, members, rsvps, tickets, polls, outbox, seen_links restart identity cascade`
  await sql`insert into concerts (id, artist, date, venue, city, sale_start, presales) values
    ('a-2027-06-18', 'Band A', '2027-06-18', 'Ziggo Dome', 'Amsterdam', '2026-12-04T09:00:00Z', ${sql.json([{ name: 'Mastercard Presale', start: '2026-12-04T09:00:00Z' }])}),
    ('b-2027-06-01', 'Band B', '2027-06-01', 'Paradiso', 'Amsterdam', '2026-12-20T09:00:00Z', '[]'),
    ('c-2026-12-09', 'Band C', '2026-12-09', 'Melkweg', 'Amsterdam', null, '[]'),
    ('d-2026-12-02', 'Band D', '2027-01-10', 'AFAS Live', 'Amsterdam', '2026-12-02T12:00:00Z', '[]')`
})
after(() => sql.end())

test('stille uren', () => {
  assert.equal(isQuiet(new Date('2026-12-02T22:30:00Z')), true) // 23:30 lokaal
  assert.equal(isQuiet(NOW), false)
})

test('poll-keuzes naar aanmelding', () => {
  assert.deepEqual(rsvpFromChoices(['Ik ga mee']), { status: 'mee', can_buy: false })
  assert.deepEqual(rsvpFromChoices(['Ik kan kaarten halen']), { status: 'mee', can_buy: true })
  assert.deepEqual(rsvpFromChoices(['Misschien']), { status: 'misschien', can_buy: false })
  assert.deepEqual(rsvpFromChoices(['Ik ga niet', 'Ik kan kaarten halen']), { status: 'niet', can_buy: false })
  assert.deepEqual(rsvpFromChoices([]), { status: null, can_buy: false })
})

test('melding alleen voor sale binnen 7 dagen, één keer', async () => {
  const wa = fakeWa()
  const r = await runJobs(wa, { now: NOW, webUrl: 'https://x.test', log: () => {} })
  assert.equal(r.announced, 2) // A (4 dec) en D (vandaag 13:00); B is te ver weg, C heeft geen sale
  assert.match(wa.sent[0].text, /Band D|Band A/)
  assert.ok(wa.sent.some((s) => s.poll === 'rsvp' && s.concert === 'a-2027-06-18'))
  const again = fakeWa()
  const r2 = await runJobs(again, { now: NOW, log: () => {} })
  assert.equal(r2.announced, 0)
})

test('stemmen, verkoopdag en kaartje kopen', async () => {
  const wa = fakeWa()
  const jan = await upsertMember({ jid: '111@lid', alt: '31611111111@s.whatsapp.net', name: 'Jan' })
  const piet = await upsertMember({ jid: '222@lid', name: 'Piet' })
  const poll = { concert_id: 'd-2026-12-02', kind: 'rsvp' }
  await applyVote({ poll, member: jan, choices: ['Ik ga mee', 'Ik kan kaarten halen'], wa })
  await applyVote({ poll, member: piet, choices: ['Misschien'], wa })
  // zelfde lid via alternatieve ID wordt herkend
  const jan2 = await upsertMember({ jid: '31611111111@s.whatsapp.net', name: 'Jan' })
  assert.equal(jan2.id, jan.id)

  const r = await runJobs(wa, { now: NOW, webUrl: 'https://x.test', log: () => {} })
  assert.equal(r.saleday, 1)
  const msg = wa.sent.find((s) => /Vandaag gaat Band D/.test(s.text || ''))
  assert.ok(msg)
  assert.deepEqual(msg.mentions, ['111@lid'])
  assert.match(msg.text, /@111/)

  await applyVote({ poll: { concert_id: 'd-2026-12-02', kind: 'bought' }, member: jan, choices: ['Ja, ik heb kaarten'], wa })
  const t = await sql`select * from tickets where concert_id = 'd-2026-12-02'`
  assert.equal(t.length, 1)
  assert.equal(t[0].holder_id, jan.id)
  // dubbele stem maakt geen tweede kaartje
  await applyVote({ poll: { concert_id: 'd-2026-12-02', kind: 'bought' }, member: jan, choices: ['Ja, ik heb kaarten'], wa })
  assert.equal((await sql`select * from tickets where concert_id = 'd-2026-12-02'`).length, 1)
})

test('reminder een week vooraf', async () => {
  const jan = (await sql`select * from members where name = 'Jan'`)[0]
  await sql`insert into rsvps (concert_id, member_id, status) values ('c-2026-12-09', ${jan.id}, 'mee')`
  await sql`insert into tickets (concert_id, buyer_id, holder_id) values ('c-2026-12-09', ${jan.id}, ${jan.id}), ('c-2026-12-09', ${jan.id}, null)`
  const wa = fakeWa()
  const r = await runJobs(wa, { now: NOW, log: () => {} })
  assert.equal(r.reminders, 1)
  const text = wa.sent.find((s) => /Over een week/.test(s.text || '')).text
  assert.match(text, /• Jan/)
  assert.match(text, /1 kaartje over/)
})

test('outbox van de webapp wordt verstuurd', async () => {
  await sql`insert into outbox (text) values ('Hallo groep')`
  const wa = fakeWa()
  await runJobs(wa, { now: NOW, log: () => {} })
  assert.equal(wa.sent[0].text, 'Hallo groep')
  assert.equal((await sql`select * from outbox where sent_at is null`).length, 0)
})

test('reminder-tekst zonder kaartjes', () => {
  const t = reminderText({ artist: 'X', date: '2027-01-01', venue: 'Y' }, [], ['Piet'], '')
  assert.match(t, /Nog niemand/)
  assert.match(t, /Piet/)
})

test('JSON-LD MusicEvent herkennen', () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"MusicEvent","name":"Fontaines D.C.","startDate":"2027-03-14T20:00:00+01:00","location":{"@type":"Place","name":"AFAS Live","address":{"addressLocality":"Amsterdam"}},"performer":[{"@type":"MusicGroup","name":"Fontaines D.C."}],"offers":{"price":"49.50","validFrom":"2026-12-11T10:00:00+01:00"}}]}</script>`
  const [e] = eventsFromJsonLd(html)
  assert.equal(e.artist, 'Fontaines D.C.')
  assert.equal(e.date, '2027-03-14')
  assert.equal(e.venue, 'AFAS Live')
  assert.equal(e.city, 'Amsterdam')
  assert.equal(e.sale_start, '2026-12-11T10:00:00+01:00')
})

test('links vinden en social media overslaan', () => {
  assert.deepEqual(findUrls('kijk https://www.paradiso.nl/nl/programma/x/123. en https://youtu.be/abc'), ['https://www.paradiso.nl/nl/programma/x/123'])
})

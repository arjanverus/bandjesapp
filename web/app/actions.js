'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { sql } from '@/lib/db'
import { requireAccess, requireMember, MEMBER_COOKIE, cookieOpts, ensureMemberAuth, newSecret, memberToken, nameKey } from '@/lib/auth'
import { push, concertUrl } from '@/lib/push'
import { extractConcert } from '@/lib/extract'
import { fmtDate } from '@/lib/format'
import { ensureGuests } from '@/lib/guests'
import { ensureFavorites, notifyFavorites, norm } from '@/lib/favorites'

const notify = (text) => sql`insert into outbox (text) values (${text})`
const refresh = (id) => { revalidatePath('/'); if (id) revalidatePath(`/c/${id}`) }

export async function chooseMember(prev, formData) {
  await requireAccess()
  await ensureMemberAuth()
  const name = String(formData.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
  if (nameKey(name).length < 2) return { error: 'Vul je naam in.' }
  const all = await sql`select id, name, claimed_at from members`
  const same = all.find((m) => nameKey(m.name) === nameKey(name))
  if (same?.claimed_at) {
    return { error: `De naam "${same.name}" is al in gebruik.`, taken: same.name }
  }
  const secret = newSecret()
  let m
  if (same) {
    // Naam stond er al (vooraf ingevuld of via de bot), maar nog niemand heeft hem geclaimd.
    ;[m] = await sql`update members set secret = ${secret}, claimed_at = now() where id = ${same.id} and claimed_at is null returning *`
    if (!m) return { error: 'Deze naam is net door iemand anders gekozen. Probeer het nog eens.' }
  } else {
    ;[m] = await sql`insert into members (name, secret, claimed_at) values (${name}, ${secret}, now()) returning *`
  }
  ;(await cookies()).set(MEMBER_COOKIE, memberToken(m), cookieOpts)
  const next = String(formData.get('next') || '/')
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/')
}

export async function setRsvp(formData) {
  const me = await requireMember()
  const id = String(formData.get('concert'))
  const status = String(formData.get('status'))
  if (status === 'weg') {
    await sql`delete from rsvps where concert_id = ${id} and member_id = ${me.id}`
  } else if (['mee', 'misschien', 'niet'].includes(status)) {
    await ensureGuests()
    const can_buy = status !== 'niet' && formData.get('can_buy') === 'on'
    const guests = status === 'niet' ? 0 : Math.max(0, Math.min(5, Number(formData.get('guests') || 0)))
    const guest_names = guests ? String(formData.get('guest_names') || '').trim().slice(0, 100) || null : null
    await sql`
      insert into rsvps (concert_id, member_id, status, can_buy, guests, guest_names) values (${id}, ${me.id}, ${status}, ${can_buy}, ${guests}, ${guest_names})
      on conflict (concert_id, member_id) do update set status = excluded.status, can_buy = excluded.can_buy,
        guests = excluded.guests, guest_names = excluded.guest_names, updated_at = now()`
  }
  refresh(id)
}

export async function addTickets(formData) {
  const me = await requireMember()
  const id = String(formData.get('concert'))
  await ensureGuests()
  const holders = formData.getAll('holder').map(Number).filter(Boolean)
  // Gastkaartjes: waarde "<lid-id>" per gast, eventueel meerdere keren.
  const guestHosts = formData.getAll('guest').map(Number).filter(Boolean)
  const extra = Math.max(0, Math.min(10, Number(formData.get('extra') || 0)))
  if (!holders.length && !guestHosts.length && !extra) return
  const [c] = await sql`select * from concerts where id = ${id}`
  for (const h of guestHosts) {
    await sql`insert into tickets (concert_id, buyer_id, holder_id, guest) values (${id}, ${me.id}, ${h}, true)`
  }
  for (const h of holders) {
    await sql`insert into tickets (concert_id, buyer_id, holder_id) values (${id}, ${me.id}, ${h})`
    await sql`insert into rsvps (concert_id, member_id, status) values (${id}, ${h}, 'mee')
              on conflict (concert_id, member_id) do update set status = 'mee', updated_at = now()`
  }
  for (let i = 0; i < extra; i++) {
    await sql`insert into tickets (concert_id, buyer_id, holder_id, spare) values (${id}, ${me.id}, null, true)`
  }
  const names = holders.length ? (await sql`select name from members where id in ${sql(holders)} order by name`).map((m) => m.name) : []
  const hostNames = guestHosts.length ? (await sql`select id, name from members where id in ${sql([...new Set(guestHosts)])}`) : []
  const guestLabels = [...new Set(guestHosts)].map((h) => {
    const n = guestHosts.filter((x) => x === h).length
    return `${n > 1 ? n + ' gasten' : 'gast'} van ${hostNames.find((m) => m.id === h)?.name}`
  })
  const all = [...names, ...guestLabels]
  const total = holders.length + guestHosts.length + extra
  const line = `${me.name} heeft ${total} kaart${total > 1 ? 'en' : ''} voor ${c.artist}` +
    (all.length ? ` voor ${all.join(', ')}` : '') + (extra ? `${names.length ? ', plus' : ':'} ${extra} over` : '') + '.'
  await notify(`🎫 ${line}`)
  const interested = await sql`select member_id from rsvps where concert_id = ${id} and status in ('mee','misschien')`
  await push([...new Set([...holders, ...guestHosts, ...interested.map((r) => r.member_id)])], { title: `🎫 Kaartjes voor ${c.artist}`, body: line, url: concertUrl(id), tag: `tickets-${id}` }, { except: me.id })
  refresh(id)
}

export async function markSpare(formData) {
  const me = await requireMember()
  const tid = Number(formData.get('ticket'))
  const [t] = await sql`select t.*, c.artist from tickets t join concerts c on c.id = t.concert_id where t.id = ${tid}`
  if (!t || (t.holder_id !== me.id && t.buyer_id !== me.id)) return
  await sql`update tickets set spare = true, updated_at = now() where id = ${tid}`
  if (t.guest) {
    // Gast kan niet: alleen het aantal gasten verlagen, de gastheer gaat gewoon nog.
    await sql`update rsvps set guests = greatest(guests - 1, 0), updated_at = now() where concert_id = ${t.concert_id} and member_id = ${t.holder_id}`
  } else if (t.holder_id === me.id) {
    await sql`update rsvps set status = 'niet', can_buy = false, updated_at = now() where concert_id = ${t.concert_id} and member_id = ${me.id}`
  }
  await notify(`🔁 ${me.name} kan toch niet naar ${t.artist}. Er is een kaartje over, wie neemt het over?`)
  await push('all', { title: `🔁 Kaartje over: ${t.artist}`, body: `${me.name} kan toch niet. Wie neemt het kaartje over?`, url: concertUrl(t.concert_id), tag: `spare-${t.concert_id}` }, { except: me.id })
  refresh(t.concert_id)
}

export async function takeTicket(formData) {
  const me = await requireMember()
  const tid = Number(formData.get('ticket'))
  const [t] = await sql`select t.*, c.artist from tickets t join concerts c on c.id = t.concert_id where t.id = ${tid} and t.spare`
  if (!t) return
  await sql`update tickets set holder_id = ${me.id}, spare = false, guest = false, updated_at = now() where id = ${tid}`
  await sql`insert into rsvps (concert_id, member_id, status) values (${t.concert_id}, ${me.id}, 'mee')
            on conflict (concert_id, member_id) do update set status = 'mee', updated_at = now()`
  const [b] = await sql`select name from members where id = ${t.buyer_id}`
  await notify(`✅ ${me.name} neemt het kaartje voor ${t.artist} over. Regel het even met ${b.name}.`)
  await push([t.buyer_id, ...(t.holder_id ? [t.holder_id] : [])], { title: `✅ Kaartje overgenomen`, body: `${me.name} neemt het kaartje voor ${t.artist} over. Regel het even samen.`, url: concertUrl(t.concert_id), tag: `take-${t.id}` }, { except: me.id })
  refresh(t.concert_id)
}

export async function removeTicket(formData) {
  const me = await requireMember()
  const tid = Number(formData.get('ticket'))
  const [t] = await sql`select * from tickets where id = ${tid}`
  if (!t || t.buyer_id !== me.id) return
  await sql`delete from tickets where id = ${tid}`
  refresh(t.concert_id)
}

export async function addConcert(formData) {
  const me = await requireMember()
  const artist = String(formData.get('artist') || '').trim()
  const date = String(formData.get('date') || '')
  if (!artist || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
  const sale = String(formData.get('sale_start') || '')
  const saleIso = sale ? new Date(sale + (sale.length === 16 ? ':00' : '') + amsterdamOffset(sale)).toISOString() : null
  const id = `${artist.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${date}`
  await sql`
    insert into concerts (id, artist, date, venue, city, link, source, sale_start, presales, added_by)
    values (${id}, ${artist}, ${date}, ${String(formData.get('venue') || '') || null}, ${String(formData.get('city') || '') || null},
            ${String(formData.get('link') || '') || null}, 'web', ${saleIso},
            ${sql.json(saleIso ? [{ name: 'Verkoop', start: saleIso }] : [])}, ${me.id})
    on conflict (id) do nothing`
  await announceNew(id, me)
  await notifyFavorites({ except: me.id }).catch(() => {})
  refresh(id)
  redirect(`/c/${encodeURIComponent(id)}`)
}

export async function hideConcert(formData) {
  await requireMember()
  const id = String(formData.get('concert'))
  await sql`update concerts set hidden = not hidden where id = ${id}`
  refresh(id)
}

// Winter- of zomertijd voor een lokale datum in Amsterdam.
function amsterdamOffset(local) {
  const d = new Date(local + 'Z')
  const name = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Amsterdam', timeZoneName: 'shortOffset' })
    .formatToParts(d).find((p) => p.type === 'timeZoneName').value // "GMT+1"
  const h = Number(name.replace('GMT', '') || 0)
  return `${h >= 0 ? '+' : '-'}${String(Math.abs(h)).padStart(2, '0')}:00`
}

async function announceNew(id, me) {
  const [c] = await sql`select * from concerts where id = ${id}`
  if (!c || c.added_by !== me.id || c.announced_at) return
  await sql`update concerts set announced_at = now() where id = ${id}`
  await push('all', {
    title: `🎸 ${me.name} zette ${c.artist} op de lijst`,
    body: `${fmtDate(c.date)}${c.venue ? ' · ' + c.venue : ''}. Ga je mee?`,
    url: concertUrl(id), tag: `new-${id}`
  }, { except: me.id })
}

/** Link plakken (of delen naar de app): pagina lezen en concert toevoegen. */
export async function addFromLink(prev, formData) {
  const me = await requireMember()
  const raw = String(formData.get('url') || '')
  const url = (raw.match(/https?:\/\/[^\s<>"')]+/) || [])[0]
  if (!url) return { error: 'Geen link gevonden.' }
  const [known] = await sql`select id from concerts where link = ${url}`
  if (known) redirect(`/c/${encodeURIComponent(known.id)}`)
  let c = null
  try {
    c = await extractConcert(url)
  } catch (e) {
    return { error: `Kon de pagina niet openen (${e.message}). Vul het concert hieronder zelf in.`, url }
  }
  if (!c) return { error: 'Op die pagina vond ik geen concert met een datum. Vul het hieronder zelf in.', url }
  const presales = c.sale_start ? [{ name: 'Verkoop', start: c.sale_start }] : []
  await sql`
    insert into concerts (id, artist, date, venue, city, link, price, source, sale_start, presales, added_by)
    values (${c.id}, ${c.artist}, ${c.date}, ${c.venue}, ${c.city}, ${url}, ${c.price}, 'link', ${c.sale_start}, ${sql.json(presales)}, ${me.id})
    on conflict (id) do nothing`
  await announceNew(c.id, me)
  await notifyFavorites({ except: me.id }).catch(() => {})
  refresh(c.id)
  redirect(`/c/${encodeURIComponent(c.id)}`)
}

export async function addFavorite(formData) {
  const me = await requireMember()
  await ensureFavorites()
  const names = String(formData.get('artist') || '').split(/[,\n]/).map((a) => a.trim().slice(0, 80)).filter((a) => norm(a).length > 1)
  // Bekende schrijfwijze overnemen (uit favorieten van anderen of de agenda), zodat "nick cave" en "Nick Cave" één artiest zijn.
  const known = new Map()
  for (const r of await sql`select artist from concerts union all select artist from favorites`) if (!known.has(norm(r.artist))) known.set(norm(r.artist), r.artist)
  for (const raw of names) {
    const a = known.get(norm(raw)) || raw
    await sql`insert into favorites (member_id, artist, norm) values (${me.id}, ${a}, ${norm(a)}) on conflict do nothing`
  }
  revalidatePath('/ik'); revalidatePath('/')
}

export async function removeFavorite(formData) {
  const me = await requireMember()
  await ensureFavorites()
  await sql`delete from favorites where member_id = ${me.id} and norm = ${String(formData.get('norm'))}`
  revalidatePath('/ik'); revalidatePath('/')
}

// ── Concerthistorie ──
export async function linkSetlist(prev, formData) {
  const me = await requireMember()
  const { ensureHistory, syncSetlistUser, hasSetlistKey } = await import('@/lib/history')
  await ensureHistory()
  let user = String(formData.get('user') || '').trim()
  const m = user.match(/setlist\.fm\/user\/([^/?#]+)/)
  if (m) user = m[1]
  if (!user) {
    await sql`update members set setlistfm_user = null where id = ${me.id}`
    revalidatePath('/ik'); revalidatePath('/ik/concerten')
    return { ok: 'Koppeling verwijderd. Je concerten blijven staan.' }
  }
  if (!/^[\w.-]{2,40}$/.test(user)) return { error: 'Dat lijkt geen setlist.fm-gebruikersnaam.' }
  if (!hasSetlistKey()) return { error: 'De setlist.fm-sleutel (SETLISTFM_API_KEY) is nog niet ingesteld.' }
  try {
    const n = await syncSetlistUser(me.id, user)
    revalidatePath('/ik'); revalidatePath('/ik/concerten')
    return { ok: `${n} concerten opgehaald van setlist.fm. 🎉` }
  } catch (e) {
    console.error('setlist.fm koppelen', e.message, e.cause?.message || '')
    return { error: e.message === 'fetch failed' ? 'setlist.fm is even niet bereikbaar. Probeer het later nog eens.' : e.message }
  }
}

export async function addAttended(formData) {
  const me = await requireMember()
  const { ensureHistory, saveAttended } = await import('@/lib/history')
  await ensureHistory()
  const g = (k) => String(formData.get(k) || '').trim() || null
  await saveAttended(me.id, { artist: g('artist'), date: g('date'), venue: g('venue'), city: g('city'), country: g('country'), setlist_id: g('setlist_id'), url: g('url') }, g('source') === 'hand' ? 'hand' : 'zoek')
  revalidatePath('/ik'); revalidatePath('/ik/concerten')
}

export async function removeAttended(formData) {
  const me = await requireMember()
  const { ensureHistory } = await import('@/lib/history')
  await ensureHistory()
  await sql`delete from attended where member_id = ${me.id} and key = ${String(formData.get('key'))}`
  revalidatePath('/ik'); revalidatePath('/ik/concerten')
}

export async function setHome(formData) {
  const me = await requireMember()
  await sql`alter table members add column if not exists city text`
  await sql`alter table members add column if not exists max_travel int`
  const city = String(formData.get('city') || '').replace(/\s+/g, ' ').trim().slice(0, 60) || null
  const mt = Math.max(15, Math.min(240, Number(formData.get('max_travel') || 60)))
  await sql`update members set city = ${city}, max_travel = ${mt} where id = ${me.id}`
  revalidatePath('/ik')
}

/** Ster op de concertpagina: artiest als favoriet aan/uit, los van meegaan. */
export async function toggleFavorite(formData) {
  const me = await requireMember()
  await ensureFavorites()
  const { matches } = await import('@/lib/favorites')
  const artist = String(formData.get('artist') || '').trim().slice(0, 80)
  const concert = String(formData.get('concert') || '')
  if (norm(artist).length < 2) return
  const mine = await sql`select artist, norm from favorites where member_id = ${me.id}`
  const hit = mine.filter((f) => matches(artist, f.artist))
  if (hit.length) {
    await sql`delete from favorites where member_id = ${me.id} and norm in ${sql(hit.map((f) => f.norm))}`
  } else {
    await sql`insert into favorites (member_id, artist, norm) values (${me.id}, ${artist}, ${norm(artist)}) on conflict do nothing`
  }
  revalidatePath('/ik'); revalidatePath('/')
  if (concert) revalidatePath(`/c/${concert}`)
}

export async function setNotifyPrefs(formData) {
  const me = await requireMember()
  const { KINDS, ensurePushTable } = await import('@/lib/push')
  await ensurePushTable()
  const on = new Set(formData.getAll('on').map(String))
  const off = KINDS.map(([k]) => k).filter((k) => !on.has(k))
  await sql`update members set notify_off = ${off} where id = ${me.id}`
  revalidatePath('/ik')
}

/** Cijfer (1-5) en korte review voor een concert dat je zag. */
export async function rateShow(formData) {
  const me = await requireMember()
  const { ensureHistory, saveAttended, showKey } = await import('@/lib/history')
  await ensureHistory()
  const r = Number(formData.get('rating'))
  const rating = r >= 1 && r <= 5 ? Math.round(r) : null
  const review = formData.has('review') ? (String(formData.get('review') || '').trim().slice(0, 280) || null) : undefined
  let key = String(formData.get('key') || '')
  const concertId = String(formData.get('concert') || '')
  if (!key && concertId) {
    // Vanaf de concertpagina: zorg dat het concert in je "Al gezien" staat.
    const [c] = await sql`select id, artist, date::text as date, venue, city from concerts where id = ${concertId}`
    if (!c) return
    await saveAttended(me.id, c, 'app', c.id)
    key = showKey(c.artist, c.date)
  }
  if (review === undefined) {
    await sql`update attended set rating = coalesce(${rating}, rating), rated_at = now() where member_id = ${me.id} and key = ${key}`
  } else {
    await sql`update attended set rating = coalesce(${rating}, rating), review = ${review}, rated_at = now() where member_id = ${me.id} and key = ${key}`
  }
  revalidatePath('/ik'); revalidatePath('/ik/concerten'); revalidatePath('/')
  if (concertId) revalidatePath(`/c/${concertId}`)
}

// ── Concertdag ──
const hhmm = (v) => { const s = String(v || '').trim(); return /^\d{1,2}[:.]\d{2}$/.test(s) ? s.replace('.', ':').padStart(5, '0') : null }

export async function saveDayTimes(formData) {
  await requireMember()
  const { ensureConcertDay } = await import('@/lib/concertday')
  await ensureConcertDay()
  const id = String(formData.get('concert'))
  const support = String(formData.get('support') || '').trim().slice(0, 80) || null
  const note = String(formData.get('day_note') || '').trim().slice(0, 140) || null
  await sql`update concerts set doors = ${hhmm(formData.get('doors'))}, support = ${support}, support_time = ${hhmm(formData.get('support_time'))},
    main_time = ${hhmm(formData.get('main_time'))}, end_time = ${hhmm(formData.get('end_time'))}, day_note = ${note} where id = ${id}`
  revalidatePath(`/c/${id}`)
}

export async function proposeMeetup(formData) {
  const me = await requireMember()
  const { ensureConcertDay, goingIds } = await import('@/lib/concertday')
  await ensureConcertDay()
  const id = String(formData.get('concert'))
  const place = String(formData.get('place') || '').trim().slice(0, 80)
  const at = hhmm(formData.get('at'))
  if (place.length < 2) return
  const [c] = await sql`select id, artist from concerts where id = ${id}`
  if (!c) return
  const [m] = await sql`insert into meetups (concert_id, place, at, by_member) values (${id}, ${place}, ${at}, ${me.id}) returning id`
  await sql`insert into meetup_answers (meetup_id, member_id, status) values (${m.id}, ${me.id}, 'er')`
  const going = (await goingIds(id)).filter((x) => x !== me.id)
  if (going.length) await push(going, { title: `📍 ${c.artist}: afspreken bij ${place}${at ? ` om ${at}` : ''}`, body: `Voorstel van ${me.name}. Ben je erbij?`, url: `/c/${encodeURIComponent(id)}#dag`, tag: `meet-${id}` })
  revalidatePath(`/c/${id}`)
}

export async function answerMeetup(formData) {
  const me = await requireMember()
  const { ensureConcertDay } = await import('@/lib/concertday')
  await ensureConcertDay()
  const mid = Number(formData.get('meetup'))
  const status = formData.get('status') === 'later' ? 'later' : formData.get('status') === 'niet' ? 'niet' : 'er'
  const note = String(formData.get('note') || '').trim().slice(0, 60) || null
  await sql`insert into meetup_answers (meetup_id, member_id, status, note) values (${mid}, ${me.id}, ${status}, ${note})
    on conflict (meetup_id, member_id) do update set status = excluded.status, note = coalesce(excluded.note, meetup_answers.note), updated_at = now()`
  const [m] = await sql`select concert_id from meetups where id = ${mid}`
  if (m) revalidatePath(`/c/${m.concert_id}`)
}

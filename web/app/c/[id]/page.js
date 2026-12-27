import { notFound } from 'next/navigation'
import { sql } from '@/lib/db'
import { cookies } from 'next/headers'
import { KEY_COOKIE, currentMember } from '@/lib/auth'
import ShareButton from '@/components/ShareButton'
import ConcertDay from '@/components/ConcertDay'
import { ensureConcertDay } from '@/lib/concertday'
import { fmtDateTime } from '@/lib/format'
import { poster, countdown, linkKind, spotifyUrl, nameSize } from '@/lib/poster'
import { Suspense } from 'react'
import Stars, { starText } from '@/components/Stars'
import { ensureHistory, showKey } from '@/lib/history'
import { rateShow } from '../../actions'
import Faces, { Face } from '@/components/Faces'
import { allFavorites, fansOf } from '@/lib/favorites'
import { ensureGuests, withGuests } from '@/lib/guests'
import { setlistSearchUrl, latestSetlist } from '@/lib/setlist'
import { toggleFavorite, setRsvp, addTickets, markSpare, takeTicket, removeTicket, hideConcert } from '../../actions'

export const dynamic = 'force-dynamic'

const TZ = 'Europe/Amsterdam'
const part = (d, o) => new Intl.DateTimeFormat('nl-NL', { ...o, timeZone: TZ }).format(new Date(d + 'T12:00:00Z'))
const LABEL = { mee: 'Gaat mee', misschien: 'Misschien', niet: 'Kan niet' }

const longDate = (d) => part(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export async function generateMetadata({ params }) {
  const { id } = await params
  const [c] = await sql`select artist, date::text as date, venue, city, why from concerts where id = ${decodeURIComponent(id)}`
  if (!c) return { title: 'BandjesApp' }
  const title = `${c.artist} · ${longDate(c.date)}`
  const description = [c.venue, c.city].filter(Boolean).join(', ') + (c.why ? ` · ${c.why}` : '')
  return { title: `${c.artist} · BandjesApp`, description, openGraph: { title, description, siteName: 'BandjesApp', type: 'website' } }
}

/** Voor wie de link opent zonder ingelogd te zijn (bijv. vanuit WhatsApp in Safari). */
function SharedPreview({ c, hasKey }) {
  const kind = linkKind(c.link)
  return (
    <>
      <section className="poster hero" style={poster(c.artist)}>
        <div>
          <div className="name" style={{ marginTop: 10, ...nameSize(c.artist, 96) }}>{c.artist}</div>
          <div className="datebox">
            <span className="big">{part(c.date, { day: 'numeric' })}</span>
            <span className="sub">{part(c.date, { weekday: 'long' })}<br />{part(c.date, { month: 'long', year: 'numeric' })}</span>
            <span className="sub">📍 {c.venue || 'Locatie volgt'}<br /><span style={{ fontWeight: 500 }}>{c.city}</span></span>
          </div>
        </div>
      </section>
      {c.why && <p className="why-big">“{c.why}”</p>}
      <section className="panel approve" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Open in de BandjesApp</h2>
        <p style={{ marginTop: 0 }}>Hier zie je niet wie er meegaat. Dat staat in de app.</p>
        <ol className="steps">
          <li><span>Open de <b>BandjesApp</b> vanaf je beginscherm.</span></li>
          <li><span>Zoek in de Concert Radar op <b>{c.artist}</b>.</span></li>
        </ol>
        <p className="small mute" style={{ marginBottom: 0 }}>Een link uit WhatsApp opent op de iPhone altijd in Safari, niet in de app op je beginscherm. Dat bepaalt Apple.</p>
      </section>
      <div className="actions" style={{ marginTop: 14 }}>
        {c.link && <a className="btn primary" href={c.link} target="_blank" rel="noopener">{kind === 'concert' ? '🎟️ Info & kaarten' : kind === 'zoek' ? '🔎 Zoek kaarten' : '🗓️ Zaalagenda'}</a>}
        {hasKey
          ? <a className="btn" href={`/wie?next=${encodeURIComponent('/c/' + c.id)}`}>Hier inloggen</a>
          : <a className="btn" href="/koppel">Hier inloggen met koppelcode</a>}
      </div>
      {!hasKey && <p className="small mute">Nog geen BandjesApp? Open de groepslink uit de WhatsApp-groep.</p>}
    </>
  )
}

export default async function Concert({ params }) {
  const { id } = await params
  await ensureConcertDay()
  const [c] = await sql`select * from concerts where id = ${decodeURIComponent(id)}`
  if (!c) notFound()
  const jar = await cookies()
  const hasKey = !!process.env.GROUP_KEY && jar.get(KEY_COOKIE)?.value === process.env.GROUP_KEY
  const me = hasKey ? await currentMember() : null
  if (!me) return <SharedPreview c={c} hasKey={hasKey} />

  await ensureGuests()
  const rsvps = await sql`
    select r.*, m.name from rsvps r join members m on m.id = r.member_id
    where r.concert_id = ${c.id} order by array_position(array['mee','misschien','niet'], r.status), lower(m.name)`
  const tickets = await sql`
    select t.*, h.name as holder_name, b.name as buyer_name
    from tickets t left join members h on h.id = t.holder_id join members b on b.id = t.buyer_id
    where t.concert_id = ${c.id} order by t.spare, lower(coalesce(h.name, ''))`
  const members = await sql`select id, name from members where not opted_out order by lower(name)`

  const fans = fansOf(c.artist, await allFavorites())
  const mine = rsvps.find((r) => r.member_id === me.id)
  const holderIds = new Set(tickets.filter((t) => !t.spare && !t.guest).map((t) => t.holder_id))
  const guestTickets = (mid) => tickets.filter((t) => !t.spare && t.guest && t.holder_id === mid).length
  const interested = new Set(rsvps.filter((r) => r.status !== 'niet').map((r) => r.member_id))
  const candidates = [...members].sort((a, b) => interested.has(b.id) - interested.has(a.id))
  const now = new Date()
  const presales = (Array.isArray(c.presales) ? c.presales : []).filter((p) => p.start)
  const going = rsvps.filter((r) => r.status === 'mee')
  const withoutTicket = going.filter((r) => !holderIds.has(r.member_id))
  const guestsOpen = going.map((r) => ({ ...r, open: Math.max(0, (r.guests || 0) - guestTickets(r.member_id)) })).filter((r) => r.open > 0)
  const totalGoing = going.reduce((n, r) => n + 1 + (r.guests || 0), 0)
  const totalTickets = tickets.filter((t) => !t.spare).length
  const kind = linkKind(c.link)
  let host = ''
  try { host = c.link ? new URL(c.link).hostname.replace(/^www\./, '') : '' } catch {}
  const past = c.date < new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)
  let ratings = [], myRating = null, wasThere = false
  if (past) {
    await ensureHistory()
    ratings = await sql`select a.rating, a.review, a.member_id, m.name from attended a join members m on m.id = a.member_id
      where a.key = ${showKey(c.artist, c.date)} order by a.rating desc nulls last, m.name`
    myRating = ratings.find((r) => r.member_id === me.id) || null
    wasThere = !!myRating || holderIds.has(me.id) || mine?.status === 'mee'
  }
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)
  const days = Math.round((new Date(c.date + 'T12:00:00Z') - new Date(todayStr + 'T12:00:00Z')) / 864e5)
  const showDay = days >= 0 && days <= 7 && (mine?.status === 'mee' || holderIds.has(me.id) || days <= 1)
  const rated = ratings.filter((r) => r.rating)
  const avg = rated.length ? rated.reduce((n, r) => n + r.rating, 0) / rated.length : 0

  return (
    <>
      <section className="poster hero" style={poster(c.artist)}>
        <a className="back" href="/">← Radar</a>
        <form action={toggleFavorite} className="favstar">
          <input type="hidden" name="artist" value={c.artist} />
          <input type="hidden" name="concert" value={c.id} />
          <button type="submit" className={fans.some((f) => f.id === me.id) ? 'on' : ''} aria-label={fans.some((f) => f.id === me.id) ? 'Geen favoriet meer' : 'Maak favoriet'}>
            {fans.some((f) => f.id === me.id) ? '★ Favoriet' : '☆ Favoriet'}
          </button>
        </form>
        <div>
          {!past && <span className="chip" style={{ background: 'rgba(0,0,0,.45)' }}>⏳ {countdown(c.date)}</span>}
          <div className="name" style={{ marginTop: 10, ...nameSize(c.artist, 96) }}>{c.artist}</div>
          <div className="datebox">
            <span className="big">{part(c.date, { day: 'numeric' })}</span>
            <span className="sub">{part(c.date, { weekday: 'long' })}<br />{part(c.date, { month: 'long', year: 'numeric' })}</span>
            <span className="sub">📍 {c.venue || 'Locatie volgt'}<br /><span style={{ fontWeight: 500 }}>{c.city}</span></span>
          </div>
        </div>
      </section>

      {showDay && <ConcertDay c={c} me={me} days={days} goingCount={going.length} />}

      {past && (
        <section className="panel" style={{ marginTop: 18 }}>
          <h2 style={{ marginTop: 0 }}>Hoe was het? {rated.length > 0 && <span className="rated" style={{ fontSize: '.7em' }}>{avg.toFixed(1)} ★</span>}</h2>
          {wasThere ? (
            <>
              <Stars value={myRating?.rating || 0} concert={c.id} size={34} />
              {myRating?.rating ? (
                <form action={rateShow} className="review">
                  <input type="hidden" name="concert" value={c.id} />
                  <input type="text" name="review" defaultValue={myRating.review || ''} placeholder="Wat vond je ervan? (optioneel)" maxLength={280} />
                  <button className="link" type="submit">Bewaar</button>
                </form>
              ) : <p className="small mute" style={{ margin: '6px 0 0' }}>Tik op de sterren om je cijfer te geven.</p>}
            </>
          ) : <p className="small mute" style={{ margin: 0 }}>Was je erbij? Zet het in <a href="/ik/concerten">Al gezien</a> en geef je cijfer.</p>}
          {rated.filter((r) => r.member_id !== me.id).length > 0 && (
            <ul className="people" style={{ marginTop: 12 }}>
              {rated.filter((r) => r.member_id !== me.id).map((r) => (
                <li key={r.member_id}>
                  <span className="who" style={{ display: 'block' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Face name={r.name} />{r.name}</span>
                    {r.review && <span className="small" style={{ display: 'block', fontWeight: 400, marginLeft: 38, fontStyle: 'italic' }}>“{r.review}”</span>}
                  </span>
                  <span className="rated">{starText(r.rating)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {c.why && <p className="why-big">“{c.why}”</p>}
      {fans.length > 0 && (
        <p className="fans"><Faces names={fans.map((f) => f.name)} max={5} label={`⭐ Favoriet van ${fans.some((f) => f.id === me.id) ? (fans.length === 1 ? 'jou' : 'jou en ' + fans.filter((f) => f.id !== me.id).map((f) => f.name).join(', ')) : fans.map((f) => f.name).join(', ')}`} /></p>
      )}
      {c.note && <p className="small mute">{c.note}</p>}

      <div className="actions">
        {c.link && (
          <a className="btn primary" href={c.link} target="_blank" rel="noreferrer">
            {kind === 'concert' ? '🎟️ Info & kaarten' : kind === 'zoek' ? '🔎 Zoek kaarten' : '🗓️ Zaalagenda'}
          </a>
        )}
        <a className="btn ghost" href={spotifyUrl(c.artist)} target="_blank" rel="noreferrer">🎧 Alvast luisteren</a>
        <a className="btn ghost" href={`/c/${encodeURIComponent(c.id)}/agenda.ics`}>📅 Zet in agenda</a>
        <a className="btn ghost" href="#setlist">🎤 Wat spelen ze?</a>
        <ShareButton path={`/c/${encodeURIComponent(c.id)}`} title={c.artist} text={`🎸 ${c.artist} · ${longDate(c.date)}${c.venue ? ` in ${c.venue}` : ''}. Wie gaat er mee?`} />
      </div>
      {c.link && kind !== 'concert' && <p className="small mute" style={{ marginTop: -8 }}>Nog geen directe concertpagina: de link gaat naar {kind === 'zoek' ? 'de zoekresultaten op' : 'de agenda van'} {host}.</p>}

      {(presales.length > 0 || c.price) && (
        <div className="sales">
          {presales.map((p, i) => {
            const live = new Date(p.start) <= now && (!p.end || new Date(p.end) > now)
            const done = p.end ? new Date(p.end) <= now : false
            return (
              <div className="s" key={i} style={done ? { opacity: .5 } : null}>
                <span>{p.name}</span>
                <span className={live ? 'live' : ''}>{live ? '🔴 Nu bezig' : fmtDateTime(p.start)}</span>
              </div>
            )
          })}
          {c.price && <div className="s"><span>Prijs</span><span>{c.price}</span></div>}
        </div>
      )}

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>Ben jij erbij?</h2>
        <form action={setRsvp}>
          <input type="hidden" name="concert" value={c.id} />
          <div className="choice">
            <button name="status" value="mee" className={mine?.status === 'mee' ? 'on' : ''}><span>🤘</span>Ik ga!</button>
            <button name="status" value="misschien" className={mine?.status === 'misschien' ? 'on' : ''}><span>🤔</span>Misschien</button>
            <button name="status" value="niet" className={mine?.status === 'niet' ? 'on' : ''}><span>😢</span>Kan niet</button>
          </div>
          <label className="check"><input type="checkbox" name="can_buy" defaultChecked={mine?.can_buy} /> Ik kan kaarten halen als de verkoop start</label>
          <div className="guests">
            <label className="field">Ik neem iemand mee
              <select name="guests" defaultValue={String(mine?.guests || 0)}>
                <option value="0">Nee, alleen ik</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>+{n} {n === 1 ? 'persoon' : 'personen'}</option>)}
              </select>
            </label>
            <label className="field">Wie?
              <input type="text" name="guest_names" defaultValue={mine?.guest_names || ''} placeholder="optioneel" maxLength={100} />
            </label>
          </div>
          <p className="small mute" style={{ margin: '4px 0 0' }}>Tik daarna op je keuze hierboven om op te slaan.</p>
        </form>
      </section>

      <h2>De crew ({totalGoing})</h2>
      {rsvps.length ? (
        <ul className="people panel">
          {rsvps.map((r) => (
            <li key={r.member_id} style={r.status === 'niet' ? { opacity: .55 } : null}>
              <span className="who" style={{ display: 'block' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Face name={r.name} />{r.status !== 'niet' ? withGuests(r.name, r.guests) : r.name}</span>
                {r.status !== 'niet' && r.guests > 0 && <span className="small mute" style={{ display: 'block', fontWeight: 400, marginLeft: 38 }}>neemt {r.guest_names || (r.guests === 1 ? 'iemand' : `${r.guests} mensen`)} mee{guestTickets(r.member_id) ? ` · ${guestTickets(r.member_id)}× 🎫` : ''}</span>}
              </span>
              <span className="small mute">{holderIds.has(r.member_id) ? '🎫 heeft kaartje' : r.can_buy && r.status !== 'niet' ? '🛒 haalt kaarten' : LABEL[r.status]}</span>
            </li>
          ))}
        </ul>
      ) : <p className="empty">Nog niemand. Wees de eerste! 🤘</p>}

      <h2>Kaartjes ({totalTickets}{totalGoing ? ` van ${totalGoing}` : ''})</h2>
      {tickets.length > 0 && (
        <ul className="people panel">
          {tickets.map((t) => (
            <li key={t.id}>
              <span className="who">
                {t.spare ? <><span className="face" style={{ background: 'var(--sun)' }}>🔁</span>Kaartje over!</> : t.guest ? <><Face name={t.holder_name} />Gast van {t.holder_name}</> : <><Face name={t.holder_name} />{t.holder_name}</>}
                <span className="small mute" style={{ fontWeight: 400 }}>via {t.buyer_name}</span>
              </span>
              <span className="btns">
                {!t.spare && (t.holder_id === me.id || t.buyer_id === me.id) && (
                  <form action={markSpare}><input type="hidden" name="ticket" value={t.id} /><button className="link">Kan niet, zet over</button></form>
                )}
                {t.spare && !holderIds.has(me.id) && (
                  <form action={takeTicket}><input type="hidden" name="ticket" value={t.id} /><button className="primary">Ik neem het!</button></form>
                )}
                {t.buyer_id === me.id && (
                  <form action={removeTicket}><input type="hidden" name="ticket" value={t.id} /><button className="link">Verwijder</button></form>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(withoutTicket.length > 0 || guestsOpen.length > 0) && <p className="small mute">Nog geen kaartje: {[...withoutTicket.map((r) => r.name), ...guestsOpen.map((r) => `${r.open > 1 ? r.open + ' gasten' : 'gast'} van ${r.name}`)].join(', ')}</p>}

      <details open={totalTickets === 0 && going.length > 0}>
        <summary>Ik heb kaarten gekocht 🎉</summary>
        <form action={addTickets} className="panel">
          <input type="hidden" name="concert" value={c.id} />
          <p className="small mute" style={{ marginTop: 0 }}>Voor wie zijn ze? De groep krijgt een melding.</p>
          {candidates.map((m) => (
            <label key={m.id} className="check">
              <input type="checkbox" name="holder" value={m.id} defaultChecked={m.id === me.id && !holderIds.has(me.id)} disabled={holderIds.has(m.id)} />
              <Face name={m.name} /> {m.name}{holderIds.has(m.id) ? ' (heeft er al een)' : interested.has(m.id) ? ' · wil mee' : ''}
            </label>
          ))}
          {guestsOpen.flatMap((r) => Array.from({ length: r.open }, (_, i) => (
            <label key={`g${r.member_id}-${i}`} className="check">
              <input type="checkbox" name="guest" value={r.member_id} />
              <Face name={r.name} /> Gast van {r.name}{r.guest_names ? ` (${r.guest_names})` : ''}
            </label>
          )))}
          <label className="field" style={{ maxWidth: 240 }}>Extra kaartjes voor nog niemand<input type="number" name="extra" min="0" max="10" defaultValue="0" /></label>
          <p style={{ marginBottom: 0 }}><button className="primary" type="submit">Opslaan</button></p>
        </form>
      </details>

      <h2 id="setlist">Wat spelen ze?</h2>
      <Suspense fallback={<p className="small mute">Setlist ophalen…</p>}>
        <Setlist artist={c.artist} />
      </Suspense>

      <form action={hideConcert} style={{ marginTop: 32 }}>
        <input type="hidden" name="concert" value={c.id} />
        <button className="link">{c.hidden ? 'Weer tonen in de agenda' : 'Verberg dit concert voor de groep'}</button>
      </form>
    </>
  )
}

async function Setlist({ artist }) {
  const s = await latestSetlist(artist)
  const all = <a href={setlistSearchUrl(artist)} target="_blank" rel="noreferrer">Alle setlists op setlist.fm ↗</a>
  if (!s) return <p className="panel small">Bekijk wat {artist} de laatste tijd speelt: {all}</p>
  const when = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(s.date + 'T12:00:00Z'))
  return (
    <div className="panel setlist">
      <p className="small mute" style={{ marginTop: 0 }}>Laatste show: {when}, {s.venue}{s.city ? `, ${s.city}` : ''}</p>
      <ol>
        {s.songs.map((x, i) => (
          <li key={i} className={x.encore && !s.songs[i - 1]?.encore ? 'encore' : ''}>
            <a href={`https://open.spotify.com/search/${encodeURIComponent(artist + ' ' + x.name)}`} target="_blank" rel="noreferrer">{x.name}</a>
            {x.cover && <span className="small mute"> ({x.cover} cover)</span>}
          </li>
        ))}
      </ol>
      <p className="small" style={{ marginBottom: 0 }}><a href={s.url} target="_blank" rel="noreferrer">Bekijk op setlist.fm ↗</a> · {all}</p>
    </div>
  )
}

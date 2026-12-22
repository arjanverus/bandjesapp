import { headers } from 'next/headers'
import { sql } from '@/lib/db'
import { requireMember, memberToken } from '@/lib/auth'
import { fmtDate, today } from '@/lib/format'
import { ensureFavorites, matches, norm } from '@/lib/favorites'
import { feedToken } from '@/lib/ics'
import { Face } from '@/components/Faces'
import PushToggle from '@/components/PushToggle'
import { addFavorite, removeFavorite } from '../actions'

export const dynamic = 'force-dynamic'

export default async function Ik() {
  const me = await requireMember()
  await ensureFavorites()
  const favs = await sql`select artist, norm from favorites where member_id = ${me.id} order by lower(artist)`
  const upcoming = await sql`select id, artist, date, venue from concerts where not hidden and date >= ${today()} order by date`
  const hits = upcoming.filter((c) => favs.some((f) => matches(c.artist, f.artist)))
  // Artiesten uit de agenda als suggestie (nog niet als favoriet).
  const mine = new Set(favs.map((f) => f.norm))
  const suggest = [...new Set(upcoming.map((c) => c.artist))].filter((a) => !mine.has(norm(a))).slice(0, 40)
  const others = await sql`
    select f.artist, array_agg(m.name order by m.name) as names from favorites f join members m on m.id = f.member_id
    where f.member_id <> ${me.id} group by f.artist, f.norm order by count(*) desc, lower(f.artist) limit 12`

  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host')
  const feed = `${host}/agenda/${feedToken(me.id)}.ics`

  return (
    <>
      <p className="kicker">Jouw BandjesApp</p>
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Face name={me.name} />{me.name}</h1>

      <h2>Je favoriete artiesten ⭐</h2>
      <p className="small mute">Komt er een concert van een van je favorieten in de app, dan krijg je een eigen melding. De Concertradar zoekt ook gericht naar deze artiesten.</p>
      <form action={addFavorite} className="addfav">
        <input type="text" name="artist" list="artiesten" placeholder="Bijv. Fontaines D.C." autoComplete="off" required maxLength={200} />
        <datalist id="artiesten">{suggest.map((a) => <option key={a} value={a} />)}</datalist>
        <button className="primary" type="submit">Voeg toe</button>
      </form>
      {favs.length ? (
        <ul className="favs">
          {favs.map((f) => (
            <li key={f.norm}>{f.artist}
              <form action={removeFavorite}><input type="hidden" name="norm" value={f.norm} /><button aria-label={`${f.artist} verwijderen`}>×</button></form>
            </li>
          ))}
        </ul>
      ) : <p className="empty">Nog geen favorieten. Tip: meerdere tegelijk kan, met komma's ertussen.</p>}

      {hits.length > 0 && (
        <>
          <h2>Komt eraan van jouw favorieten</h2>
          <ul className="people panel">
            {hits.map((c) => (
              <li key={c.id}><a href={`/c/${encodeURIComponent(c.id)}`} className="who">⭐ {c.artist}</a><span className="small mute">{fmtDate(c.date)}{c.venue ? ` · ${c.venue}` : ''}</span></li>
            ))}
          </ul>
        </>
      )}

      {others.length > 0 && (
        <>
          <h2>Favorieten van de rest</h2>
          <ul className="favs">
            {others.map((o) => (
              <li key={o.artist} style={{ background: 'rgba(255,255,255,.06)', borderColor: 'rgba(255,255,255,.12)', paddingRight: 12 }} title={o.names.join(', ')}>
                {o.artist}<span className="small mute" style={{ fontWeight: 400 }}>&nbsp;· {o.names.join(', ')}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Meldingen</h2>
      <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY} />

      <h2>In je agenda 📅</h2>
      <section className="panel">
        <p style={{ marginTop: 0 }}>Abonneer je op je eigen BandjesApp-agenda. Elk concert waar je <b>Ik ga!</b> op zegt, komt er vanzelf in te staan, en verdwijnt weer als je afhaakt.</p>
        <a className="btn primary" href={`webcal://${feed}`}>📅 Abonneer in Agenda</a>
        <p className="small mute" style={{ marginBottom: 0 }}>Werkt het niet? Kopieer deze link en voeg hem toe als agenda-abonnement: <span style={{ wordBreak: 'break-all' }}>https://{feed}</span></p>
      </section>

      <h2>Nieuwe telefoon? 🔑</h2>
      <section className="panel">
        <p style={{ marginTop: 0 }}>Met je persoonlijke link kom je op een andere telefoon direct binnen als {me.name}. Bewaar hem goed en deel hem met niemand.</p>
        <details>
          <summary>Toon mijn persoonlijke link</summary>
          <p className="small" style={{ wordBreak: 'break-all', userSelect: 'all' }}>https://{host}/join?k={encodeURIComponent(process.env.GROUP_KEY || '')}&amp;m={memberToken(me)}</p>
        </details>
      </section>
    </>
  )
}

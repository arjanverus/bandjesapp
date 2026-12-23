import { headers } from 'next/headers'
import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import LoginRequests from '@/components/LoginRequests'
import { fmtDate, today } from '@/lib/format'
import { ensureFavorites, matches, norm } from '@/lib/favorites'
import { feedToken } from '@/lib/ics'
import { historyStats, syncAppConcerts } from '@/lib/history'
import { starText } from '@/components/Stars'
import { Face } from '@/components/Faces'
import PushToggle from '@/components/PushToggle'
import { addFavorite, removeFavorite, setHome, setNotifyPrefs } from '../actions'
import { KINDS, ensurePushTable } from '@/lib/push'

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
    select mode() within group (order by f.artist) as artist, array_agg(m.name order by m.name) as names from favorites f join members m on m.id = f.member_id
    where f.member_id <> ${me.id} group by f.norm order by count(*) desc, min(lower(f.artist)) limit 12`

  await sql`alter table members add column if not exists city text`
  await sql`alter table members add column if not exists max_travel int`
  await ensurePushTable()
  const [home] = await sql`select city, max_travel, notify_off from members where id = ${me.id}`
  await syncAppConcerts(me.id)
  const stats = await historyStats(me.id)
  const toppers = await sql`select artist, date::text as d, venue, rating, review from attended where member_id = ${me.id} and rating is not null order by rating desc, date desc limit 5`
  const favSuggest = stats.top.filter((t) => !mine.has(norm(t.artist))).slice(0, 5)

  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host')
  const feed = `${host}/agenda/${feedToken(me.id)}.ics`

  return (
    <>
      <p className="kicker">Jouw BandjesApp</p>
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Face name={me.name} />{me.name}</h1>
      <LoginRequests memberId={me.id} />

      <a href="/ik/concerten" className="poster feature" style={{ background: 'radial-gradient(circle at 85% 20%, rgba(255,180,0,.55), transparent 55%), radial-gradient(circle at 10% 90%, rgba(255,61,127,.6), transparent 60%), #1c1230', minHeight: 0, marginTop: 18, textDecoration: 'none' }}>
        <span className="kicker" style={{ color: '#fff' }}>Al gezien{stats.first ? ` sinds ${String(stats.first).slice(0, 4)}` : ''}</span>
        <span className="name" style={{ fontSize: 64 }}>{stats.total} concert{stats.total === 1 ? '' : 'en'}</span>
        {stats.top.length > 0 && <span className="meta">{stats.top.slice(0, 3).map((t) => `${t.n}× ${t.artist}`).join(' · ')}</span>}
        <span className="meta" style={{ marginTop: 8, fontWeight: 700 }}>{stats.total ? 'Bekijk en vul aan →' : 'Voeg je concerten toe, ook via setlist.fm →'}</span>
      </a>

      {toppers.length > 0 && (
        <>
          <h2>Jouw toppers 🏆</h2>
          <ul className="people panel">
            {toppers.map((t) => (
              <li key={t.artist + t.d}>
                <span className="who" style={{ display: 'block' }}>{t.artist}
                  <span className="small mute" style={{ display: 'block', fontWeight: 400 }}>{new Intl.DateTimeFormat('nl-NL', { month: 'short', year: 'numeric' }).format(new Date(t.d + 'T12:00:00Z'))}{t.venue ? ` · ${t.venue}` : ''}</span>
                  {t.review && <span className="small" style={{ display: 'block', fontWeight: 400, fontStyle: 'italic' }}>“{t.review}”</span>}
                </span>
                <span className="rated">{starText(t.rating)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {stats.together.length > 0 && (
        <>
          <h2>Samen gezien</h2>
          <ul className="people panel">
            {stats.together.map((t) => <li key={t.id}><span className="who"><Face name={t.name} />{t.name}</span><span className="small mute">{t.n}× samen</span></li>)}
          </ul>
        </>
      )}

      <h2>Waar woon je? 📍</h2>
      <form action={setHome} className="panel">
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="field" style={{ flex: 2 }}>Woonplaats<input type="text" name="city" defaultValue={home?.city || ''} placeholder="bijv. Utrecht" /></label>
          <label className="field" style={{ flex: 1 }}>Max. reistijd
            <select name="max_travel" defaultValue={String(home?.max_travel || 60)}>
              {[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </div>
        <p className="small mute">De Concertradar zoekt ook rond jouw woonplaats, niet alleen rond Diemen.</p>
        <button className="primary" type="submit">Bewaar</button>
      </form>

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
      {favSuggest.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <p className="small mute" style={{ margin: '0 0 6px' }}>Vaak gezien, ook favoriet maken?</p>
          <ul className="favs">
            {favSuggest.map((t) => (
              <li key={t.artist} style={{ background: 'rgba(255,255,255,.06)', borderColor: 'rgba(255,255,255,.12)' }}>{t.artist} <span className="small mute" style={{ fontWeight: 400 }}>{t.n}×</span>
                <form action={addFavorite}><input type="hidden" name="artist" value={t.artist} /><button aria-label={`${t.artist} toevoegen`} style={{ color: 'var(--sun)' }}>＋</button></form>
              </li>
            ))}
          </ul>
        </div>
      )}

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
          <p className="small mute" style={{ marginTop: -6 }}>Tik op ＋ om een artiest ook als jouw favoriet te bewaren.</p>
          <ul className="favs">
            {[...others].sort((a, b) => mine.has(norm(a.artist)) - mine.has(norm(b.artist))).map((o) => mine.has(norm(o.artist)) ? (
              <li key={o.artist} style={{ background: 'rgba(255,255,255,.06)', borderColor: 'rgba(255,255,255,.12)', paddingRight: 12 }} title={o.names.join(', ')}>
                ✓ {o.artist}<span className="small mute" style={{ fontWeight: 400 }}>&nbsp;· {o.names.join(', ')} en jij</span>
              </li>
            ) : (
              <li key={o.artist} className="adopt" style={{ padding: 0, background: 'rgba(255,255,255,.06)', borderColor: 'rgba(255,255,255,.12)' }}>
                <form action={addFavorite}>
                  <input type="hidden" name="artist" value={o.artist} />
                  <button type="submit" aria-label={`${o.artist} ook als favoriet`} title="Ook mijn favoriet">
                    <span className="plus">＋</span>{o.artist}<span className="small mute" style={{ fontWeight: 400 }}>&nbsp;· {o.names.join(', ')}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Meldingen</h2>
      <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY} />
      <details>
        <summary>Welke meldingen wil je krijgen?</summary>
        <form action={setNotifyPrefs} className="panel">
          {KINDS.map(([k, label, uitleg]) => (
            <label key={k} className="check" style={{ alignItems: 'flex-start' }}>
              <input type="checkbox" name="on" value={k} defaultChecked={!(home?.notify_off || []).includes(k)} />
              <span><b>{label}</b><br /><span className="small mute">{uitleg}</span></span>
            </label>
          ))}
          <button className="primary" type="submit">Bewaar</button>
        </form>
      </details>

      <h2>In je agenda 📅</h2>
      <section className="panel">
        <p style={{ marginTop: 0 }}>Abonneer je op je eigen BandjesApp-agenda. Elk concert waar je <b>Ik ga!</b> op zegt, komt er vanzelf in te staan, en verdwijnt weer als je afhaakt.</p>
        <a className="btn primary" href={`webcal://${feed}`}>📅 Abonneer in Agenda</a>
        <p className="small mute" style={{ marginBottom: 0 }}>Werkt het niet? Kopieer deze link en voeg hem toe als agenda-abonnement: <span style={{ wordBreak: 'break-all' }}>https://{feed}</span></p>
      </section>

      <h2>Apparaten 📱</h2>
      <section className="panel">
        <p style={{ marginTop: 0 }}>Wil je de app ook op je iPad, laptop of een nieuwe telefoon? Koppel dat apparaat met een code of QR-code.</p>
        <a className="btn primary" href="/ik/apparaten">Koppel nieuw apparaat</a>
        <details style={{ marginTop: 12 }}>
          <summary className="small">Persoonlijke link (oude manier)</summary>
          <p className="small mute">Met deze link kom je overal binnen als {me.name}. Deel hem met niemand.</p>
          <p className="small" style={{ wordBreak: 'break-all', userSelect: 'all' }}>https://{host}/join?k={encodeURIComponent(process.env.GROUP_KEY || '')}&amp;m={me.id}.{me.secret}</p>
        </details>
      </section>
    </>
  )
}

import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import { fmtDateTime, today } from '@/lib/format'
import { poster, countdown, nameSize } from '@/lib/poster'
import PushToggle from '@/components/PushToggle'
import Faces from '@/components/Faces'
import LazyList from '@/components/LazyList'
import LoginRequests from '@/components/LoginRequests'
import Discover from '@/components/Discover'
import { groupRatings } from '@/lib/history'
import { allFavorites, fansOf, norm } from '@/lib/favorites'
import { ensureGuests } from '@/lib/guests'

export const dynamic = 'force-dynamic'

const TZ = 'Europe/Amsterdam'
const part = (d, o) => new Intl.DateTimeFormat('nl-NL', { ...o, timeZone: TZ }).format(new Date(d + 'T12:00:00Z'))

function Ticket({ c }) {
  const fans = c.fans || []
  const saleSoon = c.sale_start && new Date(c.sale_start) > new Date()
  const p = poster(c.artist)
  return (
    <a className={`ticket${c.my_fav ? ' fav' : ''}`} href={`/c/${encodeURIComponent(c.id)}`}>
      <span className="stub" style={p}>
        <span className="w">{part(c.date, { weekday: 'short' })}</span>
        <span className="d">{part(c.date, { day: 'numeric' })}</span>
        <span className="m">{part(c.date, { month: 'short' }).replace('.', '')}</span>
      </span>
      <span className="body">
        <span className="a">{c.artist}</span>
        <span className="v" style={{ display: 'block' }}>{c.venue}{c.city && c.city !== 'Amsterdam' ? `, ${c.city}` : ''}</span>
        {c.why && !c.going_names.length && <span className="why" style={{ display: 'block' }}>{c.why}</span>}
        <span className="row">
          {c.my_status === 'mee' && <span className="chip hot">Jij gaat!</span>}
          {c.gr && c.gr.rating >= 4 && <span className="chip warn">{'★'.repeat(c.gr.rating)} van {c.gr.name}</span>}
          {c.is_new && <span className="chip ok">✨ Nieuw{c.added_by_name ? ` · ${c.added_by_name}` : c.source === 'concertradar' ? ' · radar' : ''}</span>}
          {c.my_fav && <span className="chip warn">⭐ Favoriet</span>}
          {!c.my_fav && fans.length > 0 && <span className="chip">⭐ {fans.length === 1 ? fans[0] : `${fans.length} fans`}</span>}
          {c.my_ticket && <span className="chip ok">🎫 Kaartje</span>}
          {saleSoon && <span className="chip warn">Verkoop {fmtDateTime(c.sale_start)}</span>}
          {c.spare > 0 && <span className="chip warn">🔁 {c.spare} over</span>}
        </span>
        {c.going_names.length > 0 && <span className="row"><Faces names={c.going_names} label={`${c.going_names.length + c.guests} gaan`} max={4} /></span>}
      </span>
    </a>
  )
}

const FILTERS = [
  ['alles', 'Alles'],
  ['favorieten', '⭐ Mijn favorieten'],
  ['groep', '👥 Met de groep'],
  ['nieuw', '✨ Nieuw'],
  ['verkoop', '🎟️ Verkoop'],
  ['gaan', '🤘 Ik ga'],
]

export default async function Home({ searchParams }) {
  const { filter = 'alles', q: rawQ = '' } = await searchParams
  const q = String(rawQ).trim().slice(0, 60)
  const me = await requireMember()
  await ensureGuests()
  const rows = await sql`
    select c.*,
      coalesce((select array_agg(m.name order by r.updated_at) from rsvps r join members m on m.id = r.member_id
                where r.concert_id = c.id and r.status = 'mee'), '{}') as going_names,
      (select count(*)::int from rsvps r where r.concert_id = c.id and r.status = 'misschien') as maybe,
      (select name from members m where m.id = c.added_by) as added_by_name,
      (case when coalesce(c.source, '') = 'concertradar' then c.created_at > now() - interval '3 days'
            else c.created_at > now() - interval '7 days' end) as is_new,
      (select coalesce(sum(r.guests), 0)::int from rsvps r where r.concert_id = c.id and r.status = 'mee') as guests,
      (select count(*)::int from tickets t where t.concert_id = c.id) as tickets,
      (select count(*)::int from tickets t where t.concert_id = c.id and t.spare) as spare,
      exists (select 1 from tickets t where t.concert_id = c.id and t.holder_id = ${me.id} and not t.spare) as my_ticket,
      (select status from rsvps r where r.concert_id = c.id and r.member_id = ${me.id}) as my_status
    from concerts c
    where not c.hidden and c.date >= ${today()}
    order by c.date`

  const tonight = await sql`select c.id, c.artist, c.date = ${today()}::date as is_today from concerts c
    where not c.hidden and c.date between ${today()}::date and ${today()}::date + 1
      and (exists (select 1 from rsvps r where r.concert_id = c.id and r.member_id = ${me.id} and r.status = 'mee')
        or exists (select 1 from tickets t where t.concert_id = c.id and t.holder_id = ${me.id} and not t.spare))
    order by c.date`
  const favs = await allFavorites()
  const gr = await groupRatings()
  for (const c of rows) {
    c.gr = gr.get(norm(c.artist)) || null
    const f = fansOf(c.artist, favs)
    c.my_fav = f.some((x) => x.id === me.id)
    c.fans = f.filter((x) => x.id !== me.id).map((x) => x.name)
  }

  const now = new Date()
  const group = rows.filter((c) => c.going_names.length + c.maybe + c.tickets > 0)
  const mine = group.filter((c) => c.my_status === 'mee' || c.my_ticket)
  const next = mine[0] || group[0]
  const soon = rows.filter((c) => !group.includes(c) && c.sale_start && new Date(c.sale_start) > now)
    .sort((a, b) => new Date(a.sale_start) - new Date(b.sale_start))
  const fresh = rows.filter((c) => c.is_new && !group.includes(c) && !soon.includes(c))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  const favRows = rows.filter((c) => c.my_fav && !group.includes(c) && !soon.includes(c) && !fresh.includes(c))
  const rest = rows.filter((c) => !group.includes(c) && !soon.includes(c) && !fresh.includes(c) && !favRows.includes(c))

  const pick = {
    favorieten: rows.filter((c) => c.my_fav),
    groep: group,
    nieuw: rows.filter((c) => c.is_new),
    verkoop: rows.filter((c) => c.sale_start && new Date(c.sale_start) > now),
    gaan: mine,
  }
  const nq = norm(q)
  const hit = (c) => !nq || norm([c.artist, c.venue, c.city, c.why, c.note].filter(Boolean).join(' ')).includes(nq)
  const active = pick[filter] ? filter : 'alles'
  const count = (k) => (k === 'alles' ? rows : pick[k]).filter(hit).length
  const qs = (k) => { const u = new URLSearchParams(); if (k !== 'alles') u.set('filter', k); if (q) u.set('q', q); const s = u.toString(); return s ? `/?${s}` : '/' }

  const bar = (
    <>
    <form className="search" action="/" role="search">
      {active !== 'alles' && <input type="hidden" name="filter" value={active} />}
      <input type="search" name="q" defaultValue={q} placeholder="Zoek artiest, zaal of stad" aria-label="Zoeken" enterKeyHint="search" />
      {q && <a href={active === 'alles' ? '/' : `/?filter=${active}`} aria-label="Wis zoekopdracht">✕</a>}
    </form>
    <nav className="filters" aria-label="Filter">
      {FILTERS.map(([k, label]) => (
        <a key={k} href={qs(k)} className={`${k === active ? 'on' : ''}${k === 'favorieten' && count(k) ? ' gold' : ''}`}>
          {label}{k !== 'alles' ? <span>{count(k)}</span> : null}
        </a>
      ))}
    </nav>
    </>
  )

  if (active !== 'alles' || q) {
    const list = (active === 'alles' ? rows : pick[active]).filter(hit)
    return (
      <>
        <p className="kicker">Concert Radar 📡</p>
        <h1>Waar gaan we heen?</h1>
        {bar}
        {list.length ? list.map((c) => <Ticket key={c.id} c={c} />) : (
          <p className="empty">{active === 'favorieten'
            ? <>Nog geen concerten van je favorieten. Tik bij een concert op ☆ Favoriet, of zet ze op je <a href="/ik">Ik-pagina</a>.</>
            : q ? `Niets gevonden voor "${q}". Staat het er nog niet in? Voeg het toe via ＋ Toevoegen.` : 'Niets gevonden met dit filter.'}</p>
        )}
      </>
    )
  }

  return (
    <>
      <p className="kicker">Hoi {me.name} 👋 · Concert Radar 📡</p>
      <h1>Waar gaan we heen?</h1>
      <LoginRequests memberId={me.id} />
      {tonight.map((c) => (
        <a key={c.id} href={`/c/${encodeURIComponent(c.id)}#dag`} className="panel approve" style={{ display: 'block', textDecoration: 'none', margin: '12px 0' }}>
          <b>🎉 {c.is_today ? 'Vanavond' : 'Morgen'}: {c.artist}</b> <span className="small">· tijden en waar jullie afspreken →</span>
        </a>
      ))}
      <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY} hideWhenOn />
      {bar}

      {next && (
        <a className="poster feature" href={`/c/${encodeURIComponent(next.id)}`} style={poster(next.artist)}>
          <span className="count">⏳ {countdown(next.date)}</span>
          <span className="kicker" style={{ color: '#fff' }}>{mine.includes(next) ? 'Jouw eerstvolgende' : 'Eerstvolgende met de groep'}</span>
          <span className="name" style={nameSize(next.artist, 60)}>{next.artist}</span>
          <span className="meta">{part(next.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {next.venue}</span>
          <span className="row"><Faces names={next.going_names} label={next.going_names.length ? `${next.going_names.length + next.guests} gaan er` : ''} /></span>
        </a>
      )}

      <h2>Met de groep</h2>
      {group.filter((c) => c !== next).length
        ? group.filter((c) => c !== next).map((c) => <Ticket key={c.id} c={c} />)
        : <p className="empty">Nog geen andere plannen. Zie je hieronder iets leuks? Tik erop en zeg dat je gaat!</p>}

      <h2>Binnenkort in de verkoop</h2>
      {soon.length ? soon.map((c) => <Ticket key={c.id} c={c} />) : <p className="empty">Geen verkoopstarts op de planning.</p>}

      <h2>Nieuw toegevoegd</h2>
      {fresh.length ? fresh.map((c) => <Ticket key={c.id} c={c} />) : <p className="empty">Deze week nog niets nieuws. Zelf iets gezien? Tik op ＋ Toevoegen.</p>}

      <Discover myFavNorms={new Set(favs.filter((f) => f.member_id === me.id).map((f) => norm(f.artist)))} upcoming={rows} />

      {favRows.length > 0 && (
        <>
          <h2>⭐ Van jouw favorieten</h2>
          {favRows.map((c) => <Ticket key={c.id} c={c} />)}
        </>
      )}

      {rest.length > 0 && (
        <>
          <h2>Meer concerten <span className="mute" style={{ fontSize: '.6em' }}>({rest.length})</span></h2>
          <LazyList>{rest.map((c) => <Ticket key={c.id} c={c} />)}</LazyList>
        </>
      )}
    </>
  )
}

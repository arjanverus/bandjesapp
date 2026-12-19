import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import { fmtDate, fmtDateTime, today } from '@/lib/format'
import PushToggle from '@/components/PushToggle'

export const dynamic = 'force-dynamic'

const STATUS = { mee: 'Jij gaat mee', misschien: 'Jij: misschien', niet: 'Jij gaat niet' }

function Card({ c }) {
  const saleSoon = c.sale_start && new Date(c.sale_start) > new Date()
  return (
    <a className="card" href={`/c/${encodeURIComponent(c.id)}`}>
      <div className="a">{c.artist}</div>
      <div className="mute small">{fmtDate(c.date)}{c.venue ? ` · ${c.venue}` : ''}{c.city && c.city !== 'Amsterdam' ? `, ${c.city}` : ''}</div>
      <div className="row">
        {saleSoon && <span className="chip warn">Verkoop {fmtDateTime(c.sale_start)}</span>}
        {c.going > 0 && <span className="chip">{c.going} mee</span>}
        {c.maybe > 0 && <span className="chip">{c.maybe} misschien</span>}
        {c.tickets > 0 && <span className="chip">{c.tickets} kaart{c.tickets > 1 ? 'en' : ''}</span>}
        {c.spare > 0 && <span className="chip warn">{c.spare} over</span>}
        {c.my_status && <span className="chip me">{STATUS[c.my_status]}</span>}
      </div>
    </a>
  )
}

export default async function Home() {
  const me = await requireMember()
  const rows = await sql`
    select c.*,
      (select count(*)::int from rsvps r where r.concert_id = c.id and r.status = 'mee') as going,
      (select count(*)::int from rsvps r where r.concert_id = c.id and r.status = 'misschien') as maybe,
      (select count(*)::int from tickets t where t.concert_id = c.id) as tickets,
      (select count(*)::int from tickets t where t.concert_id = c.id and t.spare) as spare,
      (select status from rsvps r where r.concert_id = c.id and r.member_id = ${me.id}) as my_status
    from concerts c
    where not c.hidden and c.date >= ${today()}
    order by c.date`

  const now = new Date()
  const group = rows.filter((c) => c.going + c.maybe + c.tickets > 0)
  const soon = rows.filter((c) => !group.includes(c) && c.sale_start && new Date(c.sale_start) > now)
    .sort((a, b) => new Date(a.sale_start) - new Date(b.sale_start))
  const rest = rows.filter((c) => !group.includes(c) && !soon.includes(c))

  return (
    <>
      <h1>Hoi {me.name}</h1>
      <p className="mute">Concerten van de groep. Tik op een concert om aan te geven of je meegaat of kaarten hebt.</p>
      <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY} />

      <h2>Met de groep</h2>
      {group.length ? group.map((c) => <Card key={c.id} c={c} />) : <p className="mute small">Nog niemand heeft zich ergens voor aangemeld.</p>}

      <h2>Binnenkort in de verkoop</h2>
      {soon.length ? soon.map((c) => <Card key={c.id} c={c} />) : <p className="mute small">Geen verkoopstarts op de planning.</p>}

      {rest.length > 0 && (
        <details>
          <summary>Meer concerten ({rest.length})</summary>
          {rest.map((c) => <Card key={c.id} c={c} />)}
        </details>
      )}
    </>
  )
}

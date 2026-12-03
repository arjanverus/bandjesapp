import { notFound } from 'next/navigation'
import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import { fmtDate, fmtDateTime } from '@/lib/format'
import { setRsvp, addTickets, markSpare, takeTicket, removeTicket, hideConcert } from '../../actions'

export const dynamic = 'force-dynamic'

const LABEL = { mee: 'Gaat mee', misschien: 'Misschien', niet: 'Gaat niet' }

export default async function Concert({ params }) {
  const me = await requireMember()
  const { id } = await params
  const [c] = await sql`select * from concerts where id = ${decodeURIComponent(id)}`
  if (!c) notFound()

  const rsvps = await sql`
    select r.*, m.name from rsvps r join members m on m.id = r.member_id
    where r.concert_id = ${c.id} order by array_position(array['mee','misschien','niet'], r.status), lower(m.name)`
  const tickets = await sql`
    select t.*, h.name as holder_name, b.name as buyer_name
    from tickets t left join members h on h.id = t.holder_id join members b on b.id = t.buyer_id
    where t.concert_id = ${c.id} order by t.spare, lower(coalesce(h.name, ''))`
  const members = await sql`select id, name from members where not opted_out order by lower(name)`

  const mine = rsvps.find((r) => r.member_id === me.id)
  const holderIds = new Set(tickets.filter((t) => !t.spare).map((t) => t.holder_id))
  const interested = new Set(rsvps.filter((r) => r.status !== 'niet').map((r) => r.member_id))
  const candidates = [...members].sort((a, b) => interested.has(b.id) - interested.has(a.id))
  const presales = Array.isArray(c.presales) ? c.presales : []
  const going = rsvps.filter((r) => r.status === 'mee')
  const withoutTicket = going.filter((r) => !holderIds.has(r.member_id))

  return (
    <>
      <p className="small"><a href="/">← Alle concerten</a></p>
      <h1>{c.artist}</h1>
      <p className="mute">{fmtDate(c.date)}{c.venue ? ` · ${c.venue}` : ''}{c.city ? `, ${c.city}` : ''}{c.price ? ` · ${c.price}` : ''}</p>
      {presales.map((p, i) => <p key={i} className="sale">🎟️ {p.name}: <strong>{fmtDateTime(p.start)}</strong>{p.end ? ` tot ${fmtDateTime(p.end)}` : ''}</p>)}
      {c.note && <p className="small mute">{c.note}</p>}
      {c.link && <p><a className="btn primary" href={c.link} target="_blank" rel="noreferrer">Naar de kaartverkoop</a></p>}

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>Ga je mee?</h2>
        <form action={setRsvp}>
          <input type="hidden" name="concert" value={c.id} />
          <label className="check"><input type="checkbox" name="can_buy" defaultChecked={mine?.can_buy} /> Ik kan kaarten halen als de verkoop start</label>
          <div className="btns">
            {['mee', 'misschien', 'niet'].map((s) => (
              <button key={s} name="status" value={s} className={mine?.status === s ? 'on' : ''}>{s === 'mee' ? 'Ik ga mee' : s === 'misschien' ? 'Misschien' : 'Ik ga niet'}</button>
            ))}
          </div>
        </form>
      </section>

      <h2>Wie gaan er ({going.length})</h2>
      {rsvps.length ? (
        <ul className="people panel">
          {rsvps.map((r) => (
            <li key={r.member_id}>
              <span>{r.name}{r.can_buy ? ' · kan kaarten halen' : ''}</span>
              <span className="mute small">{holderIds.has(r.member_id) ? '🎫 heeft kaartje' : LABEL[r.status]}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mute small">Nog niemand.</p>}

      <h2>Kaartjes ({tickets.length})</h2>
      {tickets.length > 0 && (
        <ul className="people panel">
          {tickets.map((t) => (
            <li key={t.id}>
              <span>
                {t.spare ? <strong>Kaartje over</strong> : t.holder_name}
                <span className="mute small"> · gekocht door {t.buyer_name}</span>
              </span>
              <span className="btns">
                {!t.spare && (t.holder_id === me.id || t.buyer_id === me.id) && (
                  <form action={markSpare}><input type="hidden" name="ticket" value={t.id} /><button className="link">Kan niet, zet over</button></form>
                )}
                {t.spare && !holderIds.has(me.id) && (
                  <form action={takeTicket}><input type="hidden" name="ticket" value={t.id} /><button className="primary">Ik neem het</button></form>
                )}
                {t.buyer_id === me.id && (
                  <form action={removeTicket}><input type="hidden" name="ticket" value={t.id} /><button className="link">Verwijder</button></form>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {withoutTicket.length > 0 && <p className="small mute">Gaan mee maar hebben nog geen kaartje: {withoutTicket.map((r) => r.name).join(', ')}</p>}

      <details open={tickets.length === 0 && going.length > 0}>
        <summary>Ik heb kaarten gekocht</summary>
        <form action={addTickets} className="panel">
          <input type="hidden" name="concert" value={c.id} />
          <p className="small mute" style={{ marginTop: 0 }}>Voor wie zijn ze? De groep krijgt een berichtje.</p>
          {candidates.map((m) => (
            <label key={m.id} className="check">
              <input type="checkbox" name="holder" value={m.id} defaultChecked={m.id === me.id && !holderIds.has(me.id)} disabled={holderIds.has(m.id)} />
              {m.name}{holderIds.has(m.id) ? ' (heeft er al een)' : interested.has(m.id) ? ' · wil mee' : ''}
            </label>
          ))}
          <label className="field" style={{ maxWidth: 220 }}>Extra kaartjes voor nog niemand<input type="number" name="extra" min="0" max="10" defaultValue="0" /></label>
          <p><button className="primary" type="submit">Opslaan</button></p>
        </form>
      </details>

      <form action={hideConcert} style={{ marginTop: 32 }}>
        <input type="hidden" name="concert" value={c.id} />
        <button className="link">{c.hidden ? 'Weer tonen in de lijst' : 'Verberg dit concert voor de groep'}</button>
      </form>
    </>
  )
}

import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import { ensureHistory, syncAppConcerts, searchShows, hasSetlistKey, showKey } from '@/lib/history'
import Faces from '@/components/Faces'
import SetlistLink from '@/components/SetlistLink'
import { addAttended, removeAttended, rateShow } from '../../actions'
import Stars from '@/components/Stars'

export const dynamic = 'force-dynamic'

const fmt = (d) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' }).format(new Date(String(d).slice(0, 10) + 'T12:00:00Z'))
const fmtY = (d) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(String(d).slice(0, 10) + 'T12:00:00Z'))

export default async function MijnConcerten({ searchParams }) {
  const me = await requireMember()
  await ensureHistory()
  await syncAppConcerts(me.id)
  const { q = '', jaar = '', stad = '' } = await searchParams
  const [{ setlistfm_user }] = await sql`select setlistfm_user from members where id = ${me.id}`

  let results = [], searchError = ''
  if (q) {
    try { results = await searchShows({ artist: q, year: /^\d{4}$/.test(jaar) ? jaar : '', city: stad }) } catch (e) { searchError = e.message }
  }
  const rows = await sql`
    select a.*, a.date::text as d,
      coalesce((select array_agg(m.name order by m.name) from attended b join members m on m.id = b.member_id
                where b.key = a.key and b.member_id <> a.member_id), '{}') as with_names
    from attended a where a.member_id = ${me.id} order by a.date desc`
  const have = new Set(rows.map((r) => r.key))
  const years = [...new Set(rows.map((r) => r.d.slice(0, 4)))]

  return (
    <>
      <a className="back" href="/ik" style={{ position: 'static', display: 'inline-block', marginBottom: 12 }}>← Ik</a>
      <p className="kicker">Al gezien</p>
      <h1>Mijn concerten ({rows.length})</h1>

      <h2>Koppel setlist.fm</h2>
      <SetlistLink user={setlistfm_user} />

      <h2>Concert zoeken</h2>
      {hasSetlistKey() ? (
        <form className="panel" action="/ik/concerten">
          <label className="field">Artiest<input type="text" name="q" defaultValue={q} required placeholder="bijv. De Staat" /></label>
          <div style={{ display: 'flex', gap: 10 }}>
            <label className="field" style={{ flex: 1 }}>Jaar<input type="number" name="jaar" defaultValue={jaar} min="1960" max="2100" placeholder="2019" /></label>
            <label className="field" style={{ flex: 2 }}>Stad<input type="text" name="stad" defaultValue={stad} placeholder="Amsterdam" /></label>
          </div>
          <button className="primary" type="submit">Zoek</button>
        </form>
      ) : <p className="empty">Zoeken werkt zodra de setlist.fm-sleutel is ingesteld.</p>}

      {q && (
        searchError ? <p className="small" style={{ color: 'var(--hot)' }}>{searchError}</p>
        : results.length ? (
          <ul className="people panel">
            {results.map((s) => {
              const k = showKey(s.artist, s.date)
              return (
                <li key={s.setlist_id || k}>
                  <span className="who" style={{ display: 'block' }}>{s.artist}<span className="small mute" style={{ display: 'block', fontWeight: 400 }}>{fmtY(s.date)} · {s.venue}{s.city ? `, ${s.city}` : ''}</span></span>
                  {have.has(k) ? <span className="chip ok">✓ Erbij</span> : (
                    <form action={addAttended}>
                      {['artist', 'date', 'venue', 'city', 'country', 'setlist_id', 'url'].map((f) => <input key={f} type="hidden" name={f} value={s[f] || ''} />)}
                      <button className="primary" style={{ whiteSpace: 'nowrap' }}>Ik was erbij</button>
                    </form>
                  )}
                </li>
              )
            })}
          </ul>
        ) : <p className="empty">Niets gevonden op setlist.fm. Probeer zonder stad of jaar, of voeg het hieronder met de hand toe.</p>
      )}

      <details>
        <summary>Met de hand toevoegen</summary>
        <form action={addAttended} className="panel">
          <input type="hidden" name="source" value="hand" />
          <label className="field">Artiest<input type="text" name="artist" required /></label>
          <label className="field">Datum<input type="date" name="date" required /></label>
          <label className="field">Zaal<input type="text" name="venue" /></label>
          <label className="field">Stad<input type="text" name="city" /></label>
          <button className="primary" type="submit">Toevoegen</button>
        </form>
      </details>

      {years.map((y) => (
        <section key={y}>
          <h2>{y} <span className="mute" style={{ fontSize: '.6em' }}>({rows.filter((r) => r.d.startsWith(y)).length})</span></h2>
          <ul className="people panel">
            {rows.filter((r) => r.d.startsWith(y)).map((r) => (
              <li key={r.key}>
                <span className="who" style={{ display: 'block' }}>
                  {r.url ? <a href={r.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>{r.artist}</a> : r.artist}
                  <span className="small mute" style={{ display: 'block', fontWeight: 400 }}>{fmt(r.d)} · {r.venue}{r.city ? `, ${r.city}` : ''}</span>
                  {r.with_names.length > 0 && <span style={{ display: 'block', marginTop: 4 }}><Faces names={r.with_names} label={`met ${r.with_names.join(', ')}`} max={4} /></span>}
                  <span style={{ display: 'block', marginTop: 6 }}><Stars value={r.rating || 0} keyId={r.key} size={22} /></span>
                  {r.rating ? (
                    <form action={rateShow} className="review">
                      <input type="hidden" name="key" value={r.key} />
                      <input type="text" name="review" defaultValue={r.review || ''} placeholder="Wat vond je ervan? (optioneel)" maxLength={280} />
                      <button className="link" type="submit">Bewaar</button>
                    </form>
                  ) : null}
                </span>
                <form action={removeAttended}><input type="hidden" name="key" value={r.key} /><button className="link" aria-label="Verwijderen">×</button></form>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!rows.length && <p className="empty">Nog geen concerten. Koppel je setlist.fm of zoek er een op.</p>}
    </>
  )
}

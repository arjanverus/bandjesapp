import { sql } from '@/lib/db'
import { requireAccess, currentMember } from '@/lib/auth'
import { chooseMember } from '../actions'

export const dynamic = 'force-dynamic'

export default async function Wie({ searchParams }) {
  await requireAccess()
  const { next = '/' } = await searchParams
  const me = await currentMember()
  const members = await sql`select id, name from members where not opted_out order by lower(name)`
  return (
    <>
      <p className="kicker">Welkom bij de BandjesApp 🎸</p>
      <h1>Wie ben jij?</h1>
      <p className="mute">Zo weet de BandjesApp wie er mee wil. Je kiest dit één keer per telefoon.</p>
      <form action={chooseMember} className="panel">
        <input type="hidden" name="next" value={next} />
        {members.length > 0 && (
          <label className="field">Kies je naam
            <select name="member" defaultValue={me?.id ?? ''}>
              <option value="">…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <label className="field" style={{ marginTop: 12 }}>{members.length ? 'Of: sta je er niet tussen? Vul je naam in' : 'Je naam'}
          <input type="text" name="name" maxLength={40} autoComplete="given-name" />
        </label>
        <p className="small mute">Wie iets zegt in de groep, komt vanzelf in deze lijst.</p>
        <button className="primary" type="submit">Verder</button>
      </form>
    </>
  )
}

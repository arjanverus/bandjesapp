import { sql } from '@/lib/db'
import { requireAccess, ensureMemberAuth } from '@/lib/auth'
import { Face } from '@/components/Faces'
import LoginForm from './LoginForm'
import { isAdmin, release, addNames, rename } from './actions'

export const dynamic = 'force-dynamic'

export default async function Beheer() {
  await requireAccess()
  if (!(await isAdmin())) {
    return (<><p className="kicker">Alleen voor de beheerder</p><h1>Beheer</h1><LoginForm /></>)
  }
  await ensureMemberAuth()
  const members = await sql`select id, name, claimed_at from members order by lower(name)`
  return (
    <>
      <p className="kicker">Alleen voor de beheerder</p>
      <h1>Leden</h1>
      <p className="small mute">Een naam is <b>in gebruik</b> zodra iemand hem op zijn telefoon heeft gekozen. Nieuwe telefoon of per ongeluk de verkeerde naam? Tik op <b>Vrijgeven</b>: de oude telefoon is dan uitgelogd en de persoon kan zijn naam opnieuw invullen.</p>
      <ul className="people panel">
        {members.map((m) => (
          <li key={m.id}>
            <form action={rename} className="who" style={{ gap: 8 }}>
              <Face name={m.name} />
              <input type="hidden" name="id" value={m.id} />
              <input name="name" defaultValue={m.name} maxLength={40} style={{ width: '8em', padding: '8px 10px' }} aria-label="Naam" />
              <button className="link" type="submit">Bewaar</button>
            </form>
            {m.claimed_at
              ? <form action={release}><input type="hidden" name="id" value={m.id} /><span className="small mute">in gebruik · </span><button className="link">Vrijgeven</button></form>
              : <span className="small mute">nog vrij</span>}
          </li>
        ))}
      </ul>
      <h2>Namen vooraf toevoegen</h2>
      <form action={addNames} className="panel">
        <label className="field">Namen, met komma's ertussen
          <input name="names" placeholder="Sanne, Joost, Lisa" />
        </label>
        <button className="primary" type="submit">Toevoegen</button>
      </form>
    </>
  )
}

import { sql } from '@/lib/db'
import { requireAccess, ensureMemberAuth } from '@/lib/auth'
import { Face } from '@/components/Faces'
import LoginForm from './LoginForm'
import { headers } from 'next/headers'
import { isAdmin, release, addNames, rename, removeMember, adminCode } from './actions'
import { ensureGuests } from '@/lib/guests'

export const dynamic = 'force-dynamic'

export default async function Beheer({ searchParams }) {
  const sp = await searchParams
  await requireAccess()
  if (!(await isAdmin())) {
    return (<><p className="kicker">Alleen voor de beheerder</p><h1>Beheer</h1><LoginForm /></>)
  }
  await ensureMemberAuth()
  await ensureGuests()
  const members = await sql`select id, name, claimed_at from members order by lower(name)`
  const host = (await headers()).get('host')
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
      <h2>Telefoon kwijt?</h2>
      <section className="panel">
        <p className="small mute" style={{ marginTop: 0 }}>Maak een koppelcode (24 uur geldig) en stuur die naar de persoon. Die logt daarmee in op het nieuwe apparaat, en houdt al zijn gegevens.</p>
        {sp.code && (() => {
          const who = members.find((m) => m.id === Number(sp.voor))
          return <p className="approve" style={{ padding: 12, borderRadius: 14 }}>Code voor <b>{who?.name}</b>: <span className="bigcode" style={{ fontSize: 28 }}>{String(sp.code)}</span><br /><span className="small" style={{ wordBreak: 'break-all' }}>Of stuur deze link: https://{host}/koppel?c={String(sp.code)}</span></p>
        })()}
        <form action={adminCode} className="row">
          <select name="id" aria-label="Lid">{members.filter((m) => m.claimed_at).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <button className="primary">Maak koppelcode</button>
        </form>
      </section>

      <h2>Lid verwijderen</h2>
      <details>
        <summary>Testaccount of oud lid helemaal weghalen</summary>
        <form action={removeMember} className="panel">
          <p className="small mute" style={{ marginTop: 0 }}>Verwijdert de naam met alle aanmeldingen, favorieten, al geziene concerten en meldingen. Kaartjes die dit lid kocht verdwijnen; kaartjes die het lid had, worden "kaartje over".</p>
          <label className="field">Wie?
            <select name="id" required defaultValue="">
              <option value="" disabled>Kies een naam</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" name="concerten" /> Ook de concerten die dit lid zelf heeft toegevoegd</label>
          <label className="check"><input type="checkbox" name="zeker" required /> Ik weet het zeker, dit kan niet ongedaan worden</label>
          <button className="primary" type="submit" style={{ background: 'var(--hot)' }}>Verwijder</button>
        </form>
      </details>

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

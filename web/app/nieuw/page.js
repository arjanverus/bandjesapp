import { requireMember } from '@/lib/auth'
import { addConcert } from '../actions'
import LinkForm from '@/components/LinkForm'

export const dynamic = 'force-dynamic'

export default async function Nieuw({ searchParams }) {
  await requireMember()
  const sp = await searchParams
  // Gedeeld via "Delen → BandjesApp" (Android) of ?url=
  const shared = [sp.url, sp.text, sp.title].filter(Boolean).join(' ')
  const initial = (shared.match(/https?:\/\/[^\s<>"')]+/) || [])[0] || ''
  return (
    <>
      <p className="kicker">Zin in iets nieuws?</p>
      <h1>Concert toevoegen</h1>
      <p className="mute">Plak een link, dan zoekt de BandjesApp zelf artiest, datum, zaal en verkoopstart op. De groep krijgt een melding.</p>
      <LinkForm initial={initial} />

      <details>
        <summary>Of vul het zelf in</summary>
        <form action={addConcert} className="panel">
          <div className="grid2">
            <label className="field">Artiest<input type="text" name="artist" required /></label>
            <label className="field">Datum concert<input type="date" name="date" required /></label>
            <label className="field">Zaal<input type="text" name="venue" /></label>
            <label className="field">Stad<input type="text" name="city" defaultValue="Amsterdam" /></label>
            <label className="field">Start (pre)sale<input type="datetime-local" name="sale_start" /></label>
            <label className="field">Link naar kaartjes<input type="url" name="link" defaultValue={initial} /></label>
          </div>
          <p><button className="primary" type="submit">Toevoegen</button></p>
        </form>
      </details>
    </>
  )
}

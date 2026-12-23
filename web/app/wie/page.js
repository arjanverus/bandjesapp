import { redirect } from 'next/navigation'
import { requireAccess, currentMember } from '@/lib/auth'
import NameForm from '@/components/NameForm'
import RequestForm from '../koppel/RequestForm'

export const dynamic = 'force-dynamic'

export default async function Wie({ searchParams }) {
  await requireAccess()
  const { next = '/' } = await searchParams
  if (await currentMember()) redirect('/ik')
  return (
    <>
      <p className="kicker">Welkom bij de BandjesApp 🎸</p>
      <h1>Wie ben jij?</h1>
      <p className="mute">Zo weet de groep wie er meegaat. Je doet dit één keer per telefoon.</p>
      <NameForm next={next} />
      <h2>Al ingelogd op een ander apparaat?</h2>
      <section className="panel">
        <p style={{ marginTop: 0 }}><a className="btn" href="/koppel">Ik heb een koppelcode</a></p>
        <p className="small mute">Geen code bij de hand? Vul je naam in, dan vragen we je andere apparaat om goedkeuring.</p>
        <RequestForm />
      </section>
    </>
  )
}

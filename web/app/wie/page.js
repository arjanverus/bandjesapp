import { redirect } from 'next/navigation'
import { requireAccess, currentMember } from '@/lib/auth'
import NameForm from '@/components/NameForm'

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
      <p className="small mute">Gebruik je de app al op een ander apparaat? <a href="/koppel">Log in met een koppelcode</a>.</p>
    </>
  )
}

import CodeForm from './CodeForm'

export const dynamic = 'force-dynamic'

export default async function Koppel({ searchParams }) {
  const { c = '' } = await searchParams
  return (
    <>
      <p className="kicker">Nieuw apparaat koppelen 🔗</p>
      <h1>Inloggen met code</h1>
      <p className="mute">Op je andere apparaat: ga naar <b>Ik › Apparaten</b> en tik op <b>Koppel nieuw apparaat</b>. Vul hier de code in die je daar ziet.</p>
      <CodeForm code={String(c).slice(0, 7)} />
      <p className="small mute">Gebruik je de app vanaf je beginscherm? Typ de code dan in die app, niet in Safari of Chrome, anders ben je alleen daar ingelogd.</p>
    </>
  )
}

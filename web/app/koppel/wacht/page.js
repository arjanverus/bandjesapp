import Poll from './Poll'

export default function Wacht() {
  return (
    <>
      <p className="kicker">Nieuw apparaat koppelen 🔗</p>
      <h1>Even goedkeuren</h1>
      <Poll />
      <p className="small mute">Liever een code? <a href="/koppel">Inloggen met koppelcode</a></p>
    </>
  )
}

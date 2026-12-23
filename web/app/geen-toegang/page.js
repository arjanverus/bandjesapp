export default function NoAccess() {
  return (
    <>
      <h1>Geen toegang</h1>
      <p className="mute">Open de BandjesApp via de link die in de WhatsApp-groep staat, of plak die link hieronder.</p>
      <form action="/join" method="get" className="panel">
        <label className="field">Groepslink of code
          <input type="text" name="k" required autoComplete="off" />
        </label>
        <p><button className="primary" type="submit">Verder</button></p>
      </form>
      <p className="mute">Gebruik je de app al op een ander apparaat? <a href="/koppel">Log in met een koppelcode</a>.</p>
    </>
  )
}

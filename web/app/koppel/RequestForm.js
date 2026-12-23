'use client'
import { useActionState } from 'react'
import { requestLogin } from './actions'

/** Naam bestaat al: vraag het apparaat waarop je al bent ingelogd om goedkeuring. */
export default function RequestForm({ name }) {
  const [state, action, pending] = useActionState(requestLogin, null)
  return (
    <form action={action} className="approve" style={{ padding: 12, borderRadius: 14, margin: '10px 0' }}>
      <input type="hidden" name="name" value={name} />
      <p style={{ margin: '0 0 8px' }}><b>Ben jij {name}, op een ander apparaat?</b></p>
      <div className="row">
        <button className="primary" type="submit" disabled={pending}>{pending ? 'Versturen…' : 'Vraag goedkeuring'}</button>
        <a className="btn" href="/koppel">Ik heb een koppelcode</a>
      </div>
      {state?.error && <p className="err">{state.error}</p>}
      <p className="small mute" style={{ margin: '8px 0 0' }}>Ben je iemand anders? Kies dan een andere naam, bijvoorbeeld met de eerste letter van je achternaam erbij.</p>
    </form>
  )
}

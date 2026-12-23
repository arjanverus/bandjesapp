'use client'
import { useActionState } from 'react'
import { redeemCode } from './actions'

export default function CodeForm({ code = '' }) {
  const [state, action, pending] = useActionState(redeemCode, null)
  return (
    <form action={action} className="panel">
      <label className="field">Koppelcode
        <input type="text" name="code" defaultValue={code} required autoComplete="one-time-code" autoCapitalize="characters" inputMode="text"
          maxLength={7} placeholder="ABC123" className="codeinput" />
      </label>
      {state?.error && <p className="err">{state.error}</p>}
      <p style={{ marginBottom: 0 }}><button className="primary" type="submit" disabled={pending}>{pending ? 'Even geduld…' : 'Inloggen'}</button></p>
    </form>
  )
}

'use client'
import { useActionState } from 'react'
import { requestLogin } from './actions'

export default function RequestForm() {
  const [state, action, pending] = useActionState(requestLogin, null)
  return (
    <form action={action}>
      <label className="field">Je naam in de app
        <input type="text" name="name" required autoComplete="name" maxLength={40} />
      </label>
      {state?.error && <p className="err">{state.error}</p>}
      <p style={{ marginBottom: 0 }}><button className="primary" type="submit" disabled={pending}>{pending ? 'Versturen…' : 'Vraag goedkeuring'}</button></p>
    </form>
  )
}

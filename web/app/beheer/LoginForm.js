'use client'
import { useActionState } from 'react'
import { login } from './actions'

export default function LoginForm() {
  const [state, action] = useActionState(login, null)
  return (
    <form action={action} className="panel">
      <label className="field">Beheercode (de IMPORT_TOKEN uit Vercel)
        <input type="password" name="token" required autoComplete="off" />
      </label>
      {state?.error && <p className="small" style={{ color: 'var(--hot)' }}>{state.error}</p>}
      <button className="primary" type="submit">Inloggen</button>
    </form>
  )
}

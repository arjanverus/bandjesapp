'use client'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { linkSetlist } from '@/app/actions'

function Submit({ linked }) {
  const { pending } = useFormStatus()
  return <button className="primary" type="submit" disabled={pending}>{pending ? 'Ophalen…' : linked ? 'Opnieuw ophalen' : 'Koppel'}</button>
}

export default function SetlistLink({ user }) {
  const [state, action] = useActionState(linkSetlist, null)
  return (
    <form action={action} className="panel">
      <label className="field">Je setlist.fm-gebruikersnaam
        <span className="addfav">
          <input type="text" name="user" defaultValue={user || ''} placeholder="bijv. arjanv" autoCapitalize="none" autoCorrect="off" />
          <Submit linked={!!user} />
        </span>
      </label>
      <p className="small mute" style={{ marginBottom: 0 }}>We halen je openbare lijst "I was there" op, en daarna elke dag de nieuwe. Geen account? Zoek je concerten hieronder op.</p>
      {state?.error && <p className="small" style={{ color: 'var(--hot)' }}>{state.error}</p>}
      {state?.ok && <p className="small" style={{ color: 'var(--ok)' }}>{state.ok}</p>}
    </form>
  )
}

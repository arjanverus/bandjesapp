'use client'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { addFromLink } from '@/app/actions'

function Submit() {
  const { pending } = useFormStatus()
  return <button className="primary" type="submit" disabled={pending}>{pending ? 'Pagina lezen…' : 'Toevoegen'}</button>
}

export default function LinkForm({ initial }) {
  const [state, action] = useActionState(addFromLink, null)
  return (
    <form action={action} className="panel">
      <label className="field">Link naar het concert (zaal, Ticketmaster, Live Nation…)
        <input type="url" name="url" defaultValue={state?.url || initial || ''} placeholder="https://" required />
      </label>
      {state?.error && <p className="small" style={{ color: 'var(--red)' }}>{state.error}</p>}
      <p style={{ marginBottom: 0 }}><Submit /></p>
    </form>
  )
}

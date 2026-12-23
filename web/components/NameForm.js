'use client'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { chooseMember } from '@/app/actions'
import RequestForm from '@/app/koppel/RequestForm'

function Submit() {
  const { pending } = useFormStatus()
  return <button className="primary" type="submit" disabled={pending}>{pending ? 'Even kijken…' : 'Verder'}</button>
}

export default function NameForm({ next }) {
  const [state, action] = useActionState(chooseMember, null)
  return (
    <>
    {state?.taken && <RequestForm name={state.taken} />}
    <form action={action} className="panel">
      <input type="hidden" name="next" value={next} />
      <label className="field">Je naam
        <input type="text" name="name" maxLength={40} autoComplete="given-name" required autoFocus placeholder="Zoals de groep je kent" />
      </label>
      {state?.error && <p className="small" style={{ color: 'var(--hot)' }}>{state.error}</p>}
      <p className="small mute">Elke naam kan maar door één persoon gebruikt worden. Daarna blijft deze telefoon jou onthouden.</p>
      <Submit />
    </form>
    </>
  )
}

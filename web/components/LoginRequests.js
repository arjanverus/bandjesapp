import { pendingRequests } from '@/lib/devices'

/** Banner als een nieuw apparaat op goedkeuring wacht. */
export default async function LoginRequests({ memberId }) {
  const reqs = await pendingRequests(memberId)
  if (!reqs.length) return null
  return (
    <a className="panel approve" href="/ik/apparaten" style={{ display: 'block', textDecoration: 'none', margin: '12px 0' }}>
      <b>🔐 {reqs[0].label} wil inloggen als jou.</b> <span className="small">Tik om goed te keuren of te weigeren.</span>
    </a>
  )
}

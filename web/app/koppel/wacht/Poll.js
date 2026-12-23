'use client'
import { useEffect, useState } from 'react'

const TEXT = {
  wacht: 'Wachten op goedkeuring… Kijk op je andere apparaat: je krijgt daar een melding, of open Ik › Apparaten.',
  geweigerd: 'Het verzoek is geweigerd of al gebruikt.',
  verlopen: 'Het verzoek is verlopen (na 10 minuten). Probeer het opnieuw.',
  geen: 'Er loopt geen verzoek vanaf dit apparaat.'
}

export default function Poll() {
  const [status, setStatus] = useState('wacht')
  useEffect(() => {
    let stop = false
    async function tick() {
      try {
        const r = await fetch('/api/koppel', { cache: 'no-store' }).then((r) => r.json())
        if (r.status === 'ok') { location.href = '/?welkom=1'; return }
        setStatus(r.status)
        if (r.status !== 'wacht') return
      } catch {}
      if (!stop) setTimeout(tick, 3000)
    }
    tick()
    return () => { stop = true }
  }, [])
  return (
    <section className="panel" aria-live="polite">
      {status === 'wacht' && <div className="pulse" aria-hidden>🔐</div>}
      <p style={{ margin: 0 }}>{TEXT[status] || TEXT.wacht}</p>
      {status !== 'wacht' && <p style={{ marginBottom: 0 }}><a className="btn" href="/wie">Opnieuw proberen</a></p>}
    </section>
  )
}

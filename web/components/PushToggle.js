'use client'

import { useEffect, useState } from 'react'

function b64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Meldingen aan/uit, met uitleg voor iPhone als de app nog niet op het beginscherm staat. */
export default function PushToggle({ vapidKey }) {
  const [state, setState] = useState('laden') // laden | ios-installeren | niet-ondersteund | uit | aan | geweigerd | bezig
  const [msg, setMsg] = useState('')

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setState(ios && !standalone ? 'ios-installeren' : 'niet-ondersteund'); return
      }
      if (ios && !standalone) { setState('ios-installeren'); return }
      if (Notification.permission === 'denied') { setState('geweigerd'); return }
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        // Bij de server opnieuw melden, voor het geval je net van naam wisselde.
        fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {})
      }
      setState(sub ? 'aan' : 'uit')
    })().catch(() => setState('niet-ondersteund'))
  }, [])

  async function enable() {
    setState('bezig'); setMsg('')
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') { setState(perm === 'denied' ? 'geweigerd' : 'uit'); return }
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(vapidKey) })
      const res = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), test: true }) })
      if (!res.ok) throw new Error(`server ${res.status}`)
      setState('aan'); setMsg('Je krijgt zo een testmelding.')
    } catch (e) {
      setState('uit'); setMsg(`Aanzetten mislukt (${e.message}). Probeer het nog eens.`)
    }
  }

  async function disable() {
    setState('bezig')
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await fetch('/api/push', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {})
      await sub.unsubscribe()
    }
    setState('uit'); setMsg('')
  }

  async function test() {
    setMsg('')
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    const res = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscription: sub?.toJSON(), test: true }) })
    setMsg(res.ok ? 'Testmelding verstuurd.' : 'Versturen mislukt.')
  }

  if (!vapidKey || state === 'laden') return null
  return (
    <section className="panel push">
      {state === 'ios-installeren' && (
        <>
          <strong>Meldingen op je iPhone?</strong>
          <p className="small" style={{ margin: '6px 0 0' }}>Tik in Safari op <b>Deel</b> (vierkantje met pijl) en kies <b>Zet op beginscherm</b>. Open de BandjesApp daarna vanaf je beginscherm en zet hier de meldingen aan.</p>
        </>
      )}
      {state === 'niet-ondersteund' && <p className="small mute" style={{ margin: 0 }}>Deze browser ondersteunt geen meldingen.</p>}
      {state === 'geweigerd' && <p className="small" style={{ margin: 0 }}>Meldingen staan uit voor de BandjesApp. Zet ze aan in <b>Instellingen → Meldingen → BandjesApp</b>.</p>}
      {(state === 'uit' || state === 'bezig') && (
        <div className="pushrow">
          <span><strong>Meldingen</strong><br /><span className="small mute">Presales, verkoopdag, kaartjes en reminders</span></span>
          <button className="primary" onClick={enable} disabled={state === 'bezig'}>{state === 'bezig' ? 'Even wachten…' : 'Zet aan'}</button>
        </div>
      )}
      {state === 'aan' && (
        <div className="pushrow">
          <span><strong>🔔 Meldingen staan aan</strong></span>
          <span className="btns"><button className="link" onClick={test}>Test</button><button className="link" onClick={disable}>Zet uit</button></span>
        </div>
      )}
      {msg && <p className="small mute" style={{ margin: '8px 0 0' }}>{msg}</p>}
    </section>
  )
}

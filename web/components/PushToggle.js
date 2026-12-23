'use client'

import { useEffect, useState } from 'react'

function b64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Meldingen aan/uit, met uitleg voor iPhone als de app nog niet op het beginscherm staat. */
export default function PushToggle({ vapidKey, hideWhenOn = false }) {
  const [state, setState] = useState('laden') // laden | ios-installeren | niet-ondersteund | uit | aan | geweigerd | bezig
  const [msg, setMsg] = useState('')
  const [os, setOs] = useState('') // ios | android | anders
  const [installEvt, setInstallEvt] = useState(null)

  useEffect(() => {
    const ua = navigator.userAgent
    setOs(/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'anders')
    // Android/Chrome: eigen "installeer"-knop i.p.v. de browserbalk.
    const onPrompt = (e) => { e.preventDefault(); setInstallEvt(e) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  async function install() {
    installEvt.prompt()
    await installEvt.userChoice.catch(() => {})
    setInstallEvt(null)
  }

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
  if (hideWhenOn && state === 'aan' && !msg) return null
  return (
    <section className="panel push">
      {state === 'ios-installeren' && (
        <>
          <strong>📲 Zet de BandjesApp op je beginscherm</strong>
          <p className="small mute" style={{ margin: '4px 0 10px' }}>Dan opent hij als een echte app en krijg je meldingen. Duurt 10 seconden:</p>
          <ol className="steps">
            <li><span className="ico">⬆️</span><span>Tik onderin Safari op <b>Deel</b> <span className="mute">(zie je die niet: eerst op <b>•••</b>)</span></span></li>
            <li><span className="ico">➕</span><span>Kies <b>Zet op beginscherm</b> en tik op <b>Voeg toe</b></span></li>
            <li><span className="ico">🔔</span><span>Open de BandjesApp vanaf je beginscherm en tik hier op <b>Zet aan</b></span></li>
          </ol>
        </>
      )}
      {state === 'niet-ondersteund' && <p className="small mute" style={{ margin: 0 }}>Deze browser ondersteunt geen meldingen.</p>}
      {state === 'geweigerd' && (
        <p className="small" style={{ margin: 0 }}>Meldingen staan uit voor de BandjesApp. {os === 'ios'
          ? <>Zet ze aan in <b>Instellingen → Meldingen → BandjesApp</b>.</>
          : os === 'android'
            ? <>Tik in Chrome op het slotje (of de schuifjes) links van het adres → <b>Machtigingen</b> → <b>Meldingen</b> aan. Heb je de app geïnstalleerd: houd het icoon ingedrukt → <b>App-info</b> → <b>Meldingen</b>.</>
            : <>Zet ze aan via het slotje links van het adres in je browser.</>}</p>
      )}
      {(state === 'uit' || state === 'bezig') && (
        <div className="pushrow">
          <span><strong>Meldingen{os === 'android' ? ' op je telefoon' : ''}</strong><br /><span className="small mute">Presales, verkoopdag, kaartjes en reminders</span></span>
          <button className="primary" onClick={enable} disabled={state === 'bezig'}>{state === 'bezig' ? 'Even wachten…' : 'Zet aan'}</button>
        </div>
      )}
      {state === 'aan' && (
        <div className="pushrow">
          <span><strong>🔔 Meldingen staan aan</strong></span>
          <span className="btns"><button className="link" onClick={test}>Test</button><button className="link" onClick={disable}>Zet uit</button></span>
        </div>
      )}
      {installEvt && (
        <div className="pushrow" style={{ marginTop: 10 }}>
          <span className="small">📲 Zet de BandjesApp op je beginscherm, dan opent hij als een echte app.</span>
          <button className="link" onClick={install}>Installeer</button>
        </div>
      )}
      {msg && <p className="small mute" style={{ margin: '8px 0 0' }}>{msg}</p>}
    </section>
  )
}

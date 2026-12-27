'use client'
import { useState } from 'react'

/** Deel een concert: deelmenu op de telefoon (WhatsApp e.d.), anders de link kopiëren. */
export default function ShareButton({ path, title, text }) {
  const [done, setDone] = useState(false)
  async function share() {
    const url = new URL(path, location.origin).href
    try {
      if (navigator.share) { await navigator.share({ title, text: `${text}\n`, url }); return }
    } catch (e) { if (e?.name === 'AbortError') return }
    try { await navigator.clipboard.writeText(`${text}\n${url}`) } catch {
      const t = document.createElement('textarea'); t.value = `${text}\n${url}`; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove()
    }
    setDone(true); setTimeout(() => setDone(false), 2500)
  }
  return <button type="button" className="btn ghost" onClick={share}>{done ? '✓ Link gekopieerd' : '📤 Deel'}</button>
}

import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { sql } from '@/lib/db'
import { requireMember } from '@/lib/auth'
import { ensureDevices, pendingRequests } from '@/lib/devices'
import { makeCode, answerRequest, removeDevice, logoutHere } from '@/app/koppel/actions'

export const dynamic = 'force-dynamic'

const when = (d) => new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(d))
const ago = (d) => {
  const min = Math.round((Date.now() - new Date(d)) / 60e3)
  return min < 60 ? 'net nog' : min < 24 * 60 ? 'vandaag' : `${Math.round(min / 1440)} dagen geleden`
}

export default async function Apparaten() {
  const me = await requireMember()
  await ensureDevices()
  const host = (await headers()).get('host')
  const proto = host?.startsWith('localhost') ? 'http' : 'https'
  const [code] = await sql`select code, expires_at from link_codes where member_id = ${me.id} and kind = 'code' and used_at is null and expires_at > now() order by created_at desc limit 1`
  const requests = await pendingRequests(me.id)
  const devices = await sql`select id, label, created_at, last_seen from devices where member_id = ${me.id} order by last_seen desc`
  const link = code && `${proto}://${host}/koppel?c=${code.code}`
  const qr = code && await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#0d0716', light: '#ffffff' } })

  return (
    <>
      <p className="kicker"><a href="/ik" style={{ textDecoration: 'none' }}>← Ik</a></p>
      <h1>Apparaten</h1>
      <p className="mute">Gebruik de BandjesApp ook op je iPad, laptop of een nieuwe telefoon, als {me.name}.</p>

      {requests.map((r) => (
        <section key={r.code} className="panel approve">
          <p style={{ marginTop: 0 }}><b>🔐 {r.label}</b> wil inloggen als {me.name} <span className="small mute">({when(r.created_at)})</span></p>
          <p className="small mute">Alleen goedkeuren als jij dat zelf bent.</p>
          <div className="row">
            <form action={answerRequest}><input type="hidden" name="code" value={r.code} /><input type="hidden" name="ok" value="1" /><button className="primary">Goedkeuren</button></form>
            <form action={answerRequest}><input type="hidden" name="code" value={r.code} /><button className="btn">Weigeren</button></form>
          </div>
        </section>
      ))}

      <h2>Koppel nieuw apparaat</h2>
      {code ? (
        <section className="panel koppel">
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="small mute" style={{ margin: '12px 0 4px' }}>Scan de QR-code met de camera van je andere apparaat, of open daar de app en vul deze code in:</p>
          <p className="bigcode">{code.code.slice(0, 3)} {code.code.slice(3)}</p>
          <p className="small mute" style={{ marginBottom: 0 }}>Geldig tot {when(code.expires_at).split(' ').pop()} en maar één keer te gebruiken.</p>
        </section>
      ) : (
        <section className="panel">
          <ol className="steps">
            <li><span>Tik hieronder op <b>Toon koppelcode</b>.</span></li>
            <li><span>Scan de QR-code met je andere apparaat, of typ daar de code in bij <b>Ik heb een koppelcode</b>.</span></li>
            <li><span>Klaar: je bent daar ook ingelogd.</span></li>
          </ol>
          <form action={makeCode}><button className="primary">Toon koppelcode</button></form>
        </section>
      )}

      <h2>Ingelogd op</h2>
      <ul className="people panel">
        <li>
          <span className="who" style={{ display: 'block' }}>📱 Eerste apparaat{!me.device_id && <span className="chip ok" style={{ marginLeft: 8 }}>dit apparaat</span>}
            <span className="small mute" style={{ display: 'block', fontWeight: 400 }}>Waar je je naam koos, of via je persoonlijke link</span></span>
          {me.device_id && <form action={removeDevice}><input type="hidden" name="id" value="eerste" /><button className="link">Afmelden</button></form>}
        </li>
        {devices.map((d) => (
          <li key={d.id}>
            <span className="who" style={{ display: 'block' }}>{/iPhone|iPad|Android/.test(d.label || '') ? '📱' : '💻'} {d.label || 'Apparaat'}{d.id === me.device_id && <span className="chip ok" style={{ marginLeft: 8 }}>dit apparaat</span>}
              <span className="small mute" style={{ display: 'block', fontWeight: 400 }}>gekoppeld {when(d.created_at)} · laatst gebruikt {ago(d.last_seen)}</span></span>
            {d.id !== me.device_id && <form action={removeDevice}><input type="hidden" name="id" value={d.id} /><button className="link">Afmelden</button></form>}
          </li>
        ))}
      </ul>
      <p className="small mute">Afmelden van het eerste apparaat maakt ook je oude persoonlijke link ongeldig.</p>
      {me.device_id && <form action={logoutHere}><button className="link">Dit apparaat uitloggen</button></form>}
    </>
  )
}

import { currentMeetup } from '@/lib/concertday'
import { saveDayTimes, proposeMeetup, answerMeetup } from '@/app/actions'
import { Face } from '@/components/Faces'

const ST = { er: ['ok', 'is er'], later: ['warn', 'komt later'], niet: ['', 'komt direct naar de zaal'] }

export default async function ConcertDay({ c, me, days, goingCount }) {
  const meet = await currentMeetup(c.id)
  const mine = meet?.answers.find((a) => a.member_id === me.id)
  const times = [
    [c.doors, 'Deuren open'],
    [c.support_time, c.support ? `Voorprogramma: ${c.support}` : 'Voorprogramma'],
    [c.main_time, c.artist],
    [c.end_time, 'Einde'],
  ].filter(([t]) => t)
  if (c.support && !c.support_time) times.splice(1, 0, ['', `Voorprogramma: ${c.support}`])
  const er = meet ? meet.answers.filter((a) => a.status === 'er').length : 0
  return (
    <section id="dag" className="concertday">
      <p className="kicker" style={{ marginBottom: 4 }}>{days === 0 ? 'Vanavond 🎉' : days === 1 ? 'Morgen 🎉' : `Over ${days} dagen 🎉`}</p>
      <div className="panel">
        <h2 style={{ marginTop: 0 }}>⏰ Tijden</h2>
        {times.length ? times.map(([t, label], i) => <div key={i} className="time"><b>{t || ''}</b><span>{label}</span></div>)
          : <p className="small mute" style={{ margin: 0 }}>Nog geen tijden. Weet jij ze? Vul ze hieronder in, dan ziet de hele groep ze.</p>}
        {c.day_note && <p className="small" style={{ margin: '8px 0 0' }}>🚆 {c.day_note}</p>}
        <details style={{ marginTop: 10 }}>
          <summary className="small">{times.length ? 'Tijden aanpassen' : 'Tijden invullen'}</summary>
          <form action={saveDayTimes} className="daytimes">
            <input type="hidden" name="concert" value={c.id} />
            <label>Deuren<input type="time" name="doors" defaultValue={c.doors || ''} /></label>
            <label>Voorprogramma<input type="time" name="support_time" defaultValue={c.support_time || ''} /></label>
            <label className="wide">Wie is het voorprogramma?<input type="text" name="support" defaultValue={c.support || ''} maxLength={80} /></label>
            <label>{c.artist}<input type="time" name="main_time" defaultValue={c.main_time || ''} /></label>
            <label>Einde<input type="time" name="end_time" defaultValue={c.end_time || ''} /></label>
            <label className="wide">Terug (bijv. laatste trein 23:41)<input type="text" name="day_note" defaultValue={c.day_note || ''} maxLength={140} /></label>
            <button className="primary" type="submit">Bewaar tijden</button>
          </form>
        </details>
      </div>

      <div className={`panel ${meet ? 'approve' : ''}`} style={{ marginTop: 12 }}>
        <h2 style={{ marginTop: 0 }}>📍 Waar spreken we af?</h2>
        {meet ? (
          <>
            <p style={{ margin: '0 0 10px' }}><b>{meet.place}</b>{meet.at && <> om <b>{meet.at}</b></>}<span className="mute"> · voorstel van {meet.by_name || 'iemand'}</span></p>
            <div className="row">
              {[['er', '👍 Ik ben er'], ['later', 'Ik kom later'], ['niet', 'Direct naar de zaal']].map(([s, label]) => (
                <form key={s} action={answerMeetup}><input type="hidden" name="meetup" value={meet.id} /><input type="hidden" name="status" value={s} />
                  <button className={mine?.status === s ? 'primary' : 'btn'} type="submit">{label}</button></form>
              ))}
            </div>
            <p className="small mute" style={{ margin: '10px 0 0' }}>{er} van {goingCount} {er === 1 ? 'is er' : 'zijn er'}</p>
            {meet.answers.length > 0 && (
              <ul className="who-got">
                {meet.answers.map((a) => <li key={a.member_id}><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Face name={a.name} />{a.name}</span><span className={`chip ${ST[a.status]?.[0]}`}>{ST[a.status]?.[1]}</span></li>)}
              </ul>
            )}
          </>
        ) : <p className="small mute" style={{ margin: '0 0 8px' }}>Nog geen afspreekplek. Stel er een voor, dan krijgt iedereen die meegaat een melding.</p>}
        <details style={{ marginTop: 10 }} open={!meet}>
          <summary className="small">{meet ? 'Andere plek voorstellen' : 'Plek voorstellen'}</summary>
          <form action={proposeMeetup} className="daytimes">
            <input type="hidden" name="concert" value={c.id} />
            <label className="wide">Waar?<input type="text" name="place" required maxLength={80} placeholder="Bijv. Café De Koe of bij de ingang" /></label>
            <label>Hoe laat?<input type="time" name="at" /></label>
            <button className="primary" type="submit">Stel voor</button>
          </form>
        </details>
      </div>
    </section>
  )
}

import { requireMember } from '@/lib/auth'
import { addConcert } from '../actions'

export default async function Nieuw() {
  await requireMember()
  return (
    <>
      <h1>Concert toevoegen</h1>
      <p className="mute">Tip: een link in de WhatsApp-groep plakken werkt ook. De bot zet hem dan op de lijst.</p>
      <form action={addConcert} className="panel">
        <div className="grid2">
          <label className="field">Artiest<input type="text" name="artist" required /></label>
          <label className="field">Datum concert<input type="date" name="date" required /></label>
          <label className="field">Zaal<input type="text" name="venue" /></label>
          <label className="field">Stad<input type="text" name="city" defaultValue="Amsterdam" /></label>
          <label className="field">Start (pre)sale<input type="datetime-local" name="sale_start" /></label>
          <label className="field">Link naar kaartjes<input type="url" name="link" /></label>
        </div>
        <p><button className="primary" type="submit">Toevoegen</button></p>
      </form>
    </>
  )
}

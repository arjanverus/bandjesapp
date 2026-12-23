import { rateShow } from '@/app/actions'

/** Vijf sterren als knoppen; tikken slaat meteen op. */
export default function Stars({ value, keyId, concert, size = 26 }) {
  return (
    <form action={rateShow} className="stars" aria-label="Geef een cijfer">
      {keyId && <input type="hidden" name="key" value={keyId} />}
      {concert && <input type="hidden" name="concert" value={concert} />}
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} name="rating" value={n} className={value >= n ? 'on' : ''} style={{ fontSize: size }} aria-label={`${n} ster${n > 1 ? 'ren' : ''}`}>★</button>
      ))}
    </form>
  )
}

export const starText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n)

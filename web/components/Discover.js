import { latestDiscover } from '@/lib/discover'
import { norm } from '@/lib/favorites'
import { spotifyUrl } from '@/lib/poster'
import { toggleFavorite } from '@/app/actions'
import { poster } from '@/lib/poster'

/** Ontdek deze week: horizontale kaartjes met Spotify en ＋ Favoriet. */
export default async function Discover({ myFavNorms, upcoming }) {
  const { week, items } = await latestDiscover()
  if (!items.length) return null
  const shows = new Map()
  for (const c of upcoming) if (!shows.has(norm(c.artist))) shows.set(norm(c.artist), c)
  const label = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long' }).format(new Date(week + 'T12:00:00Z'))
  return (
    <section id="ontdek">
      <h2>🎧 Ontdek deze week <span className="mute" style={{ fontSize: '.55em' }}>· vanaf {label}</span></h2>
      <div className="discover">
        {items.map((d) => {
          const fav = myFavNorms.has(d.norm)
          const show = shows.get(d.norm)
          return (
            <div key={d.id} className="dcard" style={poster(d.artist)}>
              <div className="dname">{d.artist}</div>
              {d.because && <p className="small" style={{ margin: '6px 0 10px' }}>{d.because}</p>}
              {show && <a className="chip ok" href={`/c/${encodeURIComponent(show.id)}`} style={{ textDecoration: 'none', alignSelf: 'flex-start', marginBottom: 8 }}>🎟️ Speelt {new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' }).format(new Date(show.date + 'T12:00:00Z'))}</a>}
              <div className="row" style={{ marginTop: 'auto' }}>
                <a className="btn" href={d.link || spotifyUrl(d.artist)} target="_blank" rel="noreferrer">▶ Luister</a>
                <form action={toggleFavorite}><input type="hidden" name="artist" value={d.artist} />
                  <button className={fav ? 'btn on' : 'btn'} type="submit">{fav ? '★ Favoriet' : '＋ Favoriet'}</button></form>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const COLORS = ['#ff3d7f', '#ffb400', '#7b5cff', '#3dffa8', '#18e0ff', '#ff8a00', '#ff4fd8', '#b6ff3d']

export function faceColor(name = '') {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

export function Face({ name }) {
  return <span className="face" style={{ background: faceColor(name) }} title={name}>{(name || '?').slice(0, 1).toUpperCase()}</span>
}

export default function Faces({ names = [], max = 5, label }) {
  if (!names.length) return null
  return (
    <span className="faces">
      {names.slice(0, max).map((n, i) => <Face key={i} name={n} />)}
      <span className="more">{label ?? (names.length > max ? `+${names.length - max}` : '')}</span>
    </span>
  )
}

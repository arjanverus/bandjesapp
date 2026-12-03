const TZ = 'Europe/Amsterdam'
export const fmtDate = (d) =>
  new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).format(new Date(d + 'T12:00:00Z'))
export const fmtDateTime = (ts) =>
  new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(ts))
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())

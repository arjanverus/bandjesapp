import postgres from 'postgres'

const g = globalThis
export const sql = g.__bandjesSql ??= postgres(process.env.DATABASE_URL || process.env.POSTGRES_URL, {
  max: 3,
  idle_timeout: 20,
  onnotice: () => {},
  types: { date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x } }
})

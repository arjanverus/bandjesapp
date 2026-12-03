import postgres from 'postgres'

process.env.DATABASE_URL ||= process.env.POSTGRES_URL
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL ontbreekt (zie .env.example)')
  process.exit(1)
}

export const sql = postgres(process.env.DATABASE_URL, {
  max: 3,
  onnotice: () => {},
  types: { date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x } } // datums als 'YYYY-MM-DD'
})

/** Zoek of maak een lid op basis van WhatsApp-ID's. */
export async function upsertMember({ jid, alt, name }) {
  if (!jid) return null
  const [found] = await sql`
    select * from members
    where wa_jid in ${sql([jid, alt].filter(Boolean))} or wa_alt in ${sql([jid, alt].filter(Boolean))}
    order by (wa_jid = ${jid}) desc
    limit 1`
  if (found) {
    if ((name && name !== found.name && /^\+?\d+$/.test(found.name)) || (alt && !found.wa_alt)) {
      await sql`update members set name = ${name && /^\+?\d+$/.test(found.name) ? name : found.name},
                wa_alt = coalesce(wa_alt, ${alt ?? null}) where id = ${found.id}`
    }
    return found
  }
  const [m] = await sql`
    insert into members (name, wa_jid, wa_alt)
    values (${name || jid.split('@')[0]}, ${jid}, ${alt ?? null})
    on conflict (wa_jid) do update set wa_alt = coalesce(members.wa_alt, excluded.wa_alt)
    returning *`
  return m
}

// Gasten: mensen buiten de groep die iemand meeneemt (+1).
import { sql } from './db'

let ready = false
export async function ensureGuests() {
  if (ready) return
  await sql`alter table rsvps add column if not exists guests int not null default 0`
  await sql`alter table rsvps add column if not exists guest_names text`
  await sql`alter table tickets add column if not exists guest boolean not null default false`
  await sql`alter table tickets add column if not exists guest_name text`
  ready = true
}

/** "Sanne +2" */
export const withGuests = (name, n) => (n > 0 ? `${name} +${n}` : name)

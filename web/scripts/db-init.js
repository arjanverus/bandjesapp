// Maakt de tabellen aan in DATABASE_URL (veilig om opnieuw te draaien).
import { readFile } from 'node:fs/promises'
import postgres from 'postgres'

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url) {
  console.error('Geen DATABASE_URL gevonden. Staat hij in web/.env.local? Probeer: npx vercel env pull .env.local --environment=production')
  process.exit(1)
}
const sql = postgres(url, { onnotice: () => {} })
await sql.unsafe(await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8'))
console.log('Database klaar.')
await sql.end()

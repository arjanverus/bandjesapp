// Maakt de tabellen aan in DATABASE_URL (veilig om opnieuw te draaien).
import { readFile } from 'node:fs/promises'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} })
await sql.unsafe(await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8'))
console.log('Database klaar.')
await sql.end()

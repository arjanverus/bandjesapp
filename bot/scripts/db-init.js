// Maakt de tabellen aan (veilig om opnieuw te draaien).
import { readFile } from 'node:fs/promises'
import { sql } from '../src/db.js'

const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8')
await sql.unsafe(schema)
console.log('Database klaar.')
await sql.end()

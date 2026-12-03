// Stuur de Concertradar-lijst naar de webapp.
// Gebruik: node scripts/push-concertradar.js concerts.json https://bandjesapp.vercel.app <IMPORT_TOKEN>
import { readFile } from 'node:fs/promises'

const [file, base, token = process.env.IMPORT_TOKEN] = process.argv.slice(2)
if (!file || !base || !token) {
  console.error('Gebruik: node scripts/push-concertradar.js <concerts.json> <webapp-url> <IMPORT_TOKEN>')
  process.exit(1)
}
const res = await fetch(base.replace(/\/$/, '') + '/api/import', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  body: await readFile(file, 'utf8')
})
console.log(res.status, await res.text())
if (!res.ok) process.exit(1)

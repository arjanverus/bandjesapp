import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { KEY_COOKIE } from '@/lib/auth'
import { calendar, baseUrl, icsHeaders } from '@/lib/ics'

export async function GET(req, { params }) {
  const jar = await cookies()
  if (!process.env.GROUP_KEY || jar.get(KEY_COOKIE)?.value !== process.env.GROUP_KEY) return new Response('Geen toegang', { status: 401 })
  const { id } = await params
  const [c] = await sql`select * from concerts where id = ${decodeURIComponent(id)}`
  if (!c) return new Response('Niet gevonden', { status: 404 })
  return new Response(calendar([c], baseUrl(req), c.artist), { headers: icsHeaders(`${c.id}.ics`) })
}

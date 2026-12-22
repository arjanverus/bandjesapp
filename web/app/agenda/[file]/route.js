// Agenda-abonnement: alle concerten waar dit lid "Ik ga!" op zei. URL: /agenda/<token>.ics
import { sql } from '@/lib/db'
import { calendar, baseUrl, icsHeaders, memberFromToken } from '@/lib/ics'

export const dynamic = 'force-dynamic'

export async function GET(req, { params }) {
  const { file } = await params
  const id = memberFromToken(String(file).replace(/\.ics$/, ''))
  if (!id) return new Response('Onbekende agenda', { status: 404 })
  const concerts = await sql`
    select c.* from concerts c
    where c.date >= current_date - 30
      and (exists (select 1 from rsvps r where r.concert_id = c.id and r.member_id = ${id} and r.status = 'mee')
        or exists (select 1 from tickets t where t.concert_id = c.id and t.holder_id = ${id}))
    order by c.date`
  return new Response(calendar(concerts, baseUrl(req), 'BandjesApp'), { headers: icsHeaders('bandjesapp.ics') })
}

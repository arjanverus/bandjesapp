// Door Vercel Cron aangeroepen (vercel.json). Vercel stuurt Authorization: Bearer <CRON_SECRET>.
import { runDaily } from '@/lib/jobs'

export const maxDuration = 60

export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'niet toegestaan' }, { status: 401 })
  }
  const result = await runDaily()
  return Response.json({ ok: true, ...result })
}

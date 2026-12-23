// Het wachtende apparaat vraagt hier of het verzoek al is goedgekeurd.
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { MEMBER_COOKIE, cookieOpts } from '@/lib/auth'
import { ensureDevices, createDevice, deviceToken, REQ_COOKIE } from '@/lib/devices'

export const dynamic = 'force-dynamic'

export async function GET(req) {
  const [code, secret] = String(req.cookies.get(REQ_COOKIE)?.value || '').split('.')
  if (!code || !secret) return NextResponse.json({ status: 'geen' })
  await ensureDevices()
  const [r] = await sql`select * from link_codes where code = ${code} and secret = ${secret} and kind = 'request'`
  if (!r || r.used_at) return NextResponse.json({ status: 'geweigerd' })
  if (new Date(r.expires_at) < new Date() && !r.approved_at) return NextResponse.json({ status: 'verlopen' })
  if (!r.approved_at) return NextResponse.json({ status: 'wacht' })
  const [used] = await sql`update link_codes set used_at = now() where code = ${code} and used_at is null returning member_id`
  if (!used) return NextResponse.json({ status: 'geweigerd' })
  const d = await createDevice(r.member_id, r.label)
  const res = NextResponse.json({ status: 'ok' })
  res.cookies.set(MEMBER_COOKIE, deviceToken(d), cookieOpts)
  res.cookies.delete(REQ_COOKIE)
  return res
}

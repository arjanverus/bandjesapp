// De geheime groepslink: /join?k=<GROUP_KEY>, of persoonlijk: /join?k=<GROUP_KEY>&m=<id>.<geheim>
import { NextResponse } from 'next/server'
import { KEY_COOKIE, MEMBER_COOKIE, cookieOpts, memberFromToken, memberToken } from '@/lib/auth'

export async function GET(req) {
  const url = new URL(req.url)
  // Ook een geplakte volledige groepslink accepteren.
  let k = (url.searchParams.get('k') || '').trim()
  let mt = url.searchParams.get('m') || ''
  try { if (k.startsWith('http')) { const u = new URL(k); k = u.searchParams.get('k') || ''; mt = u.searchParams.get('m') || mt } } catch {}
  if (!process.env.GROUP_KEY || k !== process.env.GROUP_KEY) {
    return NextResponse.redirect(new URL('/geen-toegang', url))
  }
  const next = url.searchParams.get('next') || '/'
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'
  const personal = mt ? await memberFromToken(mt) : null
  const known = personal || await memberFromToken(req.cookies.get(MEMBER_COOKIE)?.value)
  const res = NextResponse.redirect(new URL(known ? safeNext : `/wie?next=${encodeURIComponent(safeNext)}`, url))
  res.cookies.set(KEY_COOKIE, process.env.GROUP_KEY, cookieOpts)
  if (personal) res.cookies.set(MEMBER_COOKIE, memberToken(personal), cookieOpts)
  return res
}

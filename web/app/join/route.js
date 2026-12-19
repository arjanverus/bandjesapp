// De geheime groepslink: /join?k=<GROUP_KEY>
import { NextResponse } from 'next/server'
import { KEY_COOKIE, MEMBER_COOKIE, cookieOpts } from '@/lib/auth'

export async function GET(req) {
  const url = new URL(req.url)
  // Ook een geplakte volledige groepslink accepteren.
  let k = (url.searchParams.get('k') || '').trim()
  try { if (k.startsWith('http')) k = new URL(k).searchParams.get('k') || '' } catch {}
  if (!process.env.GROUP_KEY || k !== process.env.GROUP_KEY) {
    return NextResponse.redirect(new URL('/geen-toegang', url))
  }
  const next = url.searchParams.get('next') || '/'
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'
  const known = req.cookies.get(MEMBER_COOKIE)?.value
  const res = NextResponse.redirect(new URL(known ? safeNext : `/wie?next=${encodeURIComponent(safeNext)}`, url))
  res.cookies.set(KEY_COOKIE, process.env.GROUP_KEY, cookieOpts)
  return res
}

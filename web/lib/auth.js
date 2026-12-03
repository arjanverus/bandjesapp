import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { sql } from './db'

export const KEY_COOKIE = 'bandjes_key'
export const MEMBER_COOKIE = 'bandjes_lid'
const YEAR = 60 * 60 * 24 * 365

/** Alleen wie de geheime groepslink heeft gebruikt, komt erin. */
export async function requireAccess() {
  const jar = await cookies()
  if (!process.env.GROUP_KEY || jar.get(KEY_COOKIE)?.value !== process.env.GROUP_KEY) redirect('/geen-toegang')
}

export async function currentMember() {
  const jar = await cookies()
  const id = Number(jar.get(MEMBER_COOKIE)?.value)
  if (!id) return null
  const [m] = await sql`select * from members where id = ${id}`
  return m ?? null
}

export async function requireMember() {
  await requireAccess()
  const m = await currentMember()
  if (!m) redirect('/wie')
  return m
}

export const cookieOpts = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: YEAR, path: '/' }

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { randomBytes } from 'node:crypto'
import { sql } from './db'

export const KEY_COOKIE = 'bandjes_key'
export const MEMBER_COOKIE = 'bandjes_lid'
const YEAR = 60 * 60 * 24 * 365

/** Alleen wie de geheime groepslink heeft gebruikt, komt erin. */
export async function requireAccess() {
  const jar = await cookies()
  if (!process.env.GROUP_KEY || jar.get(KEY_COOKIE)?.value !== process.env.GROUP_KEY) redirect('/geen-toegang')
}

let authReady = false
/** Elk lid krijgt een geheim; de cookie is "<id>.<geheim>", zodat niemand zomaar van naam kan wisselen. */
export async function ensureMemberAuth() {
  if (authReady) return
  await sql`alter table members add column if not exists secret text`
  await sql`alter table members add column if not exists claimed_at timestamptz`
  authReady = true
}

export const newSecret = () => randomBytes(18).toString('base64url')
export const memberToken = (m) => `${m.id}.${m.secret}`

/** Lid bij een token "<id>.<geheim>" (eerste apparaat) of "d.<apparaat>.<geheim>" (gekoppeld apparaat), of null. */
export async function memberFromToken(token) {
  const parts = String(token || '').split('.')
  if (parts[0] === 'd' && parts.length === 3) {
    const did = Number(parts[1])
    if (!did || !parts[2]) return null
    await ensureMemberAuth()
    try {
      const [m] = await sql`select m.*, d.id as device_id from devices d join members m on m.id = d.member_id
        where d.id = ${did} and d.secret = ${parts[2]} and m.claimed_at is not null`
      if (m) sql`update devices set last_seen = now() where id = ${did} and last_seen < now() - interval '1 hour'`.catch(() => {})
      return m ?? null
    } catch { return null } // tabel bestaat nog niet
  }
  const [idStr, secret] = parts
  const id = Number(idStr)
  if (!id || !secret) return null
  await ensureMemberAuth()
  const [m] = await sql`select * from members where id = ${id} and secret = ${secret} and claimed_at is not null`
  return m ?? null
}

export async function currentMember() {
  const jar = await cookies()
  return memberFromToken(jar.get(MEMBER_COOKIE)?.value)
}

/** Naam vergelijken zonder hoofdletters, spaties en accenten. */
export const nameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()

export async function requireMember() {
  await requireAccess()
  const m = await currentMember()
  if (!m) redirect('/wie')
  return m
}

export const cookieOpts = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: YEAR, path: '/' }

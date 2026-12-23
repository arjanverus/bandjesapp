// Meerdere apparaten per lid: een nieuw apparaat koppelen met een koppelcode (QR) of met goedkeuring vanaf een apparaat dat al is ingelogd.
// Alleen nieuwe tabellen; bestaande leden en cookies blijven gewoon werken.
import { randomBytes, randomInt } from 'node:crypto'
import { sql } from './db'
import { ensureMemberAuth } from './auth'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // zonder 0/O en 1/I
export const CODE_MINUTES = 10
export const ADMIN_CODE_HOURS = 24
export const REQ_COOKIE = 'bandjes_verzoek'

let ready = false
export async function ensureDevices() {
  if (ready) return
  await ensureMemberAuth()
  await sql`create table if not exists devices (
    id serial primary key,
    member_id int not null references members(id) on delete cascade,
    secret text not null,
    label text,
    created_at timestamptz not null default now(),
    last_seen timestamptz not null default now())`
  await sql`create table if not exists link_codes (
    code text primary key,
    member_id int not null references members(id) on delete cascade,
    kind text not null,               -- 'code' (QR/koppelcode) of 'request' (goedkeuren)
    label text,
    secret text,                      -- alleen bij 'request': geheim in de cookie van het wachtende apparaat
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    approved_at timestamptz,
    used_at timestamptz)`
  await sql`create table if not exists link_attempts (ip text not null, at timestamptz not null default now())`
  ready = true
}

export const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
export const deviceToken = (d) => `d.${d.id}.${d.secret}`

/** Korte naam voor een apparaat uit de user-agent, bijv. "iPad · Safari". */
export function deviceLabel(ua = '') {
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Apparaat'
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''
  return br ? `${os} · ${br}` : os
}

export async function createDevice(memberId, label) {
  await ensureDevices()
  const [d] = await sql`insert into devices (member_id, secret, label) values (${memberId}, ${randomBytes(18).toString('base64url')}, ${label}) returning *`
  return d
}

/** Koppelcode maken (vervangt een eerdere open code van dit lid). */
export async function createCode(memberId, { hours } = {}) {
  await ensureDevices()
  await sql`delete from link_codes where member_id = ${memberId} and kind = 'code' and used_at is null`
  const ms = hours ? hours * 3600e3 : CODE_MINUTES * 60e3
  for (let i = 0; i < 5; i++) {
    const code = newCode()
    const [c] = await sql`insert into link_codes (code, member_id, kind, expires_at) values (${code}, ${memberId}, 'code', ${new Date(Date.now() + ms)}) on conflict do nothing returning *`
    if (c) return c
  }
  throw new Error('Kon geen code maken')
}

/** Te veel foute pogingen vanaf één adres? Dan even niet. */
export async function tooManyAttempts(ip) {
  await ensureDevices()
  await sql`delete from link_attempts where at < now() - interval '1 day'`
  const [{ n }] = await sql`select count(*)::int as n from link_attempts where ip = ${ip} and at > now() - interval '15 minutes'`
  return n >= 10
}
export const recordAttempt = (ip) => sql`insert into link_attempts (ip) values (${ip})`

/** Openstaande inlogverzoeken voor dit lid. */
export async function pendingRequests(memberId) {
  await ensureDevices()
  return sql`select code, label, created_at from link_codes where member_id = ${memberId} and kind = 'request'
    and approved_at is null and used_at is null and expires_at > now() order by created_at desc`
}

'use server'
import { cookies } from 'next/headers'
import { createHash } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { sql } from '@/lib/db'
import { cookieOpts, ensureMemberAuth, nameKey } from '@/lib/auth'

const ADMIN_COOKIE = 'bandjes_beheer'
const hash = (t) => createHash('sha256').update('beheer:' + t).digest('hex')

export async function isAdmin() {
  const t = process.env.IMPORT_TOKEN
  return !!t && (await cookies()).get(ADMIN_COOKIE)?.value === hash(t)
}

export async function login(prev, formData) {
  const t = process.env.IMPORT_TOKEN
  if (!t || String(formData.get('token') || '').trim() !== t) return { error: 'Onjuiste beheercode.' }
  ;(await cookies()).set(ADMIN_COOKIE, hash(t), { ...cookieOpts, maxAge: 60 * 60 * 24 * 30 })
  revalidatePath('/beheer')
  return null
}

export async function release(formData) {
  if (!(await isAdmin())) return
  await ensureMemberAuth()
  await sql`update members set claimed_at = null, secret = null where id = ${Number(formData.get('id'))}`
  await sql`delete from devices where member_id = ${Number(formData.get('id'))}`.catch(() => {})
  revalidatePath('/beheer')
}

export async function addNames(formData) {
  if (!(await isAdmin())) return
  await ensureMemberAuth()
  const existing = new Set((await sql`select name from members`).map((m) => nameKey(m.name)))
  for (const n of String(formData.get('names') || '').split(/[,\n]/).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 40))) {
    if (nameKey(n).length < 2 || existing.has(nameKey(n))) continue
    await sql`insert into members (name) values (${n})`
    existing.add(nameKey(n))
  }
  revalidatePath('/beheer')
}

export async function rename(formData) {
  if (!(await isAdmin())) return
  const id = Number(formData.get('id'))
  const name = String(formData.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
  const clash = (await sql`select id, name from members where id <> ${id}`).some((m) => nameKey(m.name) === nameKey(name))
  if (nameKey(name).length >= 2 && !clash) await sql`update members set name = ${name} where id = ${id}`
  revalidatePath('/beheer')
}

/** Lid en al zijn gegevens verwijderen (bijv. een testaccount). */
export async function removeMember(formData) {
  if (!(await isAdmin())) return
  const id = Number(formData.get('id'))
  if (!id || formData.get('zeker') !== 'on') return
  await sql.begin(async (tx) => {
    if (formData.get('concerten') === 'on') {
      // Zelf toegevoegde concerten van dit lid (niet die uit de Concertradar).
      await tx`delete from tickets where concert_id in (select id from concerts where added_by = ${id} and coalesce(source, '') <> 'concertradar')`
      await tx`delete from rsvps where concert_id in (select id from concerts where added_by = ${id} and coalesce(source, '') <> 'concertradar')`
      await tx`delete from concerts where added_by = ${id} and coalesce(source, '') <> 'concertradar'`
    }
    await tx`update concerts set added_by = null where added_by = ${id}`
    await tx`delete from tickets where buyer_id = ${id}`
    await tx`update tickets set holder_id = null, spare = true, guest = false where holder_id = ${id}`
    await tx`delete from members where id = ${id}` // rsvps, favorieten, historie en meldingen gaan automatisch mee
  })
  revalidatePath('/beheer'); revalidatePath('/')
}

/** Koppelcode voor iemand die zijn telefoon kwijt is (24 uur geldig). */
export async function adminCode(formData) {
  if (!(await isAdmin())) return
  const { createCode, ADMIN_CODE_HOURS } = await import('@/lib/devices')
  const c = await createCode(Number(formData.get('id')), { hours: ADMIN_CODE_HOURS })
  const { redirect } = await import('next/navigation')
  redirect(`/beheer?code=${c.code}&voor=${Number(formData.get('id'))}`)
}

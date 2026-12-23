'use server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomBytes } from 'node:crypto'
import { sql } from '@/lib/db'
import { KEY_COOKIE, MEMBER_COOKIE, cookieOpts, requireAccess, requireMember, nameKey, newSecret } from '@/lib/auth'
import { ensureDevices, createCode, createDevice, deviceLabel, deviceToken, cleanCode, tooManyAttempts, recordAttempt, CODE_MINUTES, REQ_COOKIE } from '@/lib/devices'
import { push } from '@/lib/push'

async function clientInfo() {
  const h = await headers()
  return { ip: (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'onbekend', label: deviceLabel(h.get('user-agent') || '') }
}

/** Oude apparaat: maak een koppelcode. */
export async function makeCode() {
  const me = await requireMember()
  await createCode(me.id)
  redirect('/ik/apparaten?code=1')
}

/** Nieuwe apparaat: code invullen. Werkt ook zonder groepslink, want de code bewijst wie je bent. */
export async function redeemCode(prev, formData) {
  const { ip, label } = await clientInfo()
  if (await tooManyAttempts(ip)) return { error: 'Te veel pogingen. Probeer het over een kwartier opnieuw.' }
  const code = cleanCode(formData.get('code'))
  await ensureDevices()
  const [c] = await sql`update link_codes set used_at = now() where code = ${code} and kind = 'code' and used_at is null and expires_at > now() returning member_id`
  if (!c) {
    await recordAttempt(ip)
    return { error: 'Die code klopt niet of is verlopen. Maak op je andere apparaat een nieuwe.' }
  }
  const d = await createDevice(c.member_id, label)
  const jar = await cookies()
  jar.set(MEMBER_COOKIE, deviceToken(d), cookieOpts)
  if (process.env.GROUP_KEY) jar.set(KEY_COOKIE, process.env.GROUP_KEY, cookieOpts)
  redirect('/?welkom=1')
}

/** Nieuwe apparaat: vraag je ingelogde apparaat om goedkeuring. */
export async function requestLogin(prev, formData) {
  await requireAccess()
  await ensureDevices()
  const { ip, label } = await clientInfo()
  if (await tooManyAttempts(ip)) return { error: 'Te veel pogingen. Probeer het over een kwartier opnieuw.' }
  const name = String(formData.get('name') || '')
  const all = await sql`select id, name from members where claimed_at is not null`
  const m = all.find((x) => nameKey(x.name) === nameKey(name))
  if (!m) { await recordAttempt(ip); return { error: 'Die naam kennen we nog niet. Ben je nieuw? Vul dan hierboven je naam in.' } }
  await recordAttempt(ip) // telt mee, zodat niemand iemand kan bestoken met verzoeken
  const secret = randomBytes(18).toString('base64url')
  let code
  for (let i = 0; i < 5 && !code; i++) {
    const c = (await import('@/lib/devices')).newCode()
    const [r] = await sql`insert into link_codes (code, member_id, kind, label, secret, expires_at)
      values (${c}, ${m.id}, 'request', ${label}, ${secret}, ${new Date(Date.now() + CODE_MINUTES * 60e3)}) on conflict do nothing returning code`
    code = r?.code
  }
  await push([m.id], { title: '🔐 Nieuw apparaat wil inloggen', body: `${label} wil inloggen als ${m.name}. Was jij dat? Tik om goed te keuren.`, url: '/ik/apparaten', tag: `login-${code}` })
  ;(await cookies()).set(REQ_COOKIE, `${code}.${secret}`, { ...cookieOpts, maxAge: CODE_MINUTES * 60 })
  redirect('/koppel/wacht')
}

/** Oude apparaat: verzoek goedkeuren of weigeren. */
export async function answerRequest(formData) {
  const me = await requireMember()
  await ensureDevices()
  const code = String(formData.get('code'))
  if (formData.get('ok') === '1') await sql`update link_codes set approved_at = now() where code = ${code} and member_id = ${me.id} and kind = 'request' and expires_at > now()`
  else await sql`delete from link_codes where code = ${code} and member_id = ${me.id} and kind = 'request'`
  revalidatePath('/ik/apparaten'); revalidatePath('/ik'); revalidatePath('/')
}

/** Een gekoppeld apparaat afmelden, of het eerste apparaat (nieuw geheim, oude persoonlijke link vervalt). */
export async function removeDevice(formData) {
  const me = await requireMember()
  await ensureDevices()
  const id = String(formData.get('id'))
  if (id === 'eerste') {
    if (!me.device_id) return // je kunt jezelf hier niet uitloggen
    await sql`update members set secret = ${newSecret()} where id = ${me.id}`
  } else {
    await sql`delete from devices where id = ${Number(id)} and member_id = ${me.id}`
  }
  revalidatePath('/ik/apparaten')
}

/** Dit apparaat uitloggen. */
export async function logoutHere() {
  const me = await requireMember()
  await ensureDevices()
  if (me.device_id) await sql`delete from devices where id = ${me.device_id}`
  ;(await cookies()).delete(MEMBER_COOKIE)
  redirect('/wie')
}

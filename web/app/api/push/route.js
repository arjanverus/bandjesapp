// Toestel aan- of afmelden voor pushmeldingen.
import { sql } from '@/lib/db'
import { currentMember } from '@/lib/auth'
import { ensurePushTable, push } from '@/lib/push'
import { cookies } from 'next/headers'
import { KEY_COOKIE } from '@/lib/auth'

async function me() {
  const jar = await cookies()
  if (!process.env.GROUP_KEY || jar.get(KEY_COOKIE)?.value !== process.env.GROUP_KEY) return null
  return currentMember()
}

export async function POST(req) {
  const m = await me()
  if (!m) return Response.json({ error: 'niet ingelogd' }, { status: 401 })
  const { subscription, test } = await req.json().catch(() => ({}))
  await ensurePushTable()
  if (subscription?.endpoint && subscription?.keys) {
    await sql`insert into push_subscriptions (endpoint, member_id, keys) values (${subscription.endpoint}, ${m.id}, ${sql.json(subscription.keys)})
              on conflict (endpoint) do update set member_id = excluded.member_id, keys = excluded.keys`
  }
  if (test) {
    const r = await push([m.id], { title: 'BandjesApp 🎸', body: `Het werkt, ${m.name}! Je krijgt voortaan hier je meldingen.`, url: '/', tag: 'test' })
    return Response.json({ ok: true, ...r })
  }
  return Response.json({ ok: true })
}

export async function DELETE(req) {
  const m = await me()
  if (!m) return Response.json({ error: 'niet ingelogd' }, { status: 401 })
  const { endpoint } = await req.json().catch(() => ({}))
  if (endpoint) await sql`delete from push_subscriptions where endpoint = ${endpoint} and member_id = ${m.id}`
  return Response.json({ ok: true })
}

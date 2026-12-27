// Concertdag: tijden van de avond en waar de groep afspreekt. Alleen nieuwe kolommen/tabellen.
import { sql } from './db'

let ready = false
export async function ensureConcertDay() {
  if (ready) return
  for (const col of ['doors', 'support', 'support_time', 'main_time', 'end_time', 'day_note'])
    await sql`alter table concerts add column if not exists ${sql(col)} text`
  await sql`alter table concerts add column if not exists day_notified_at timestamptz`
  await sql`create table if not exists meetups (
    id serial primary key,
    concert_id text not null references concerts(id) on delete cascade,
    place text not null, at text,
    by_member int references members(id) on delete set null,
    created_at timestamptz not null default now())`
  await sql`create table if not exists meetup_answers (
    meetup_id int not null references meetups(id) on delete cascade,
    member_id int not null references members(id) on delete cascade,
    status text not null, note text,
    updated_at timestamptz not null default now(),
    primary key (meetup_id, member_id))`
  ready = true
}

/** Wie gaat er naar dit concert: "Ik ga!" of een eigen kaartje. */
export async function goingIds(concertId) {
  const r = await sql`select member_id from rsvps where concert_id = ${concertId} and status = 'mee'
    union select holder_id from tickets where concert_id = ${concertId} and not spare and not guest and holder_id is not null`
  return r.map((x) => x.member_id)
}

export async function currentMeetup(concertId) {
  await ensureConcertDay()
  const [m] = await sql`select mt.*, mb.name as by_name from meetups mt left join members mb on mb.id = mt.by_member
    where mt.concert_id = ${concertId} order by mt.created_at desc limit 1`
  if (!m) return null
  m.answers = await sql`select a.*, mb.name from meetup_answers a join members mb on mb.id = a.member_id where a.meetup_id = ${m.id} order by mb.name`
  return m
}

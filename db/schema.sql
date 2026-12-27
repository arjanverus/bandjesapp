-- BandjesApp schema (Postgres). Veilig om meerdere keren te draaien.

create table if not exists members (
  id          serial primary key,
  name        text not null,
  wa_jid      text unique,              -- WhatsApp-ID zoals de groep hem gebruikt (vaak @lid)
  wa_alt      text,                     -- alternatieve ID (telefoonnummer-jid), indien bekend
  opted_out   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists concerts (
  id            text primary key,       -- bv. "smashing-2027-06-18"
  artist        text not null,
  date          date not null,
  venue         text,
  city          text,
  link          text,
  price         text,
  note          text,
  why           text,                   -- waarom leuk (uit de Concertradar)
  source        text,                   -- 'concertradar' | 'link' | 'web'
  sale_start    timestamptz,            -- eerste (pre)sale
  presales      jsonb not null default '[]',
  added_by      int references members(id),
  hidden        boolean not null default false,
  announced_at  timestamptz,            -- melding + aanmeldpoll verstuurd
  saleday_at    timestamptz,            -- melding op de verkoopdag verstuurd
  reminder_at   timestamptz,            -- reminder 1 week vooraf verstuurd
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists concerts_link_idx on concerts(link);

create table if not exists rsvps (
  concert_id  text not null references concerts(id) on delete cascade,
  member_id   int  not null references members(id) on delete cascade,
  status      text not null check (status in ('mee','misschien','niet')),
  can_buy     boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (concert_id, member_id)
);

-- Eén rij per kaartje. buyer = wie betaalde, holder = voor wie het is.
create table if not exists tickets (
  id          serial primary key,
  concert_id  text not null references concerts(id) on delete cascade,
  buyer_id    int  not null references members(id),
  holder_id   int  references members(id),       -- null = nog niemand
  spare       boolean not null default false,    -- kaartje is over / te overnemen
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Polls die de bot verstuurde; nodig om versleutelde stemmen te ontcijferen.
create table if not exists polls (
  msg_id      text primary key,
  chat_jid    text not null,
  concert_id  text references concerts(id) on delete cascade,
  kind        text not null check (kind in ('rsvp','bought')),
  message     jsonb not null,           -- volledige WAMessage (proto als JSON)
  created_at  timestamptz not null default now()
);

-- Berichten die de webapp in de groep wil laten zetten; de bot verstuurt ze.
create table if not exists outbox (
  id          serial primary key,
  text        text not null,
  mentions    jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);

-- Links die de bot al heeft bekeken (ook als het geen concert was).
create table if not exists seen_links (
  url         text primary key,
  concert_id  text references concerts(id) on delete set null,
  seen_at     timestamptz not null default now()
);

-- Opslag voor Baileys-berichten (retries) – klein houden.
create table if not exists wa_messages (
  id          text primary key,         -- remoteJid:msgId
  message     jsonb not null,
  created_at  timestamptz not null default now()
);

-- Pushmeldingen (web-app). Eén rij per toestel.
create table if not exists push_subscriptions (
  endpoint    text primary key,
  member_id   int not null references members(id) on delete cascade,
  keys        jsonb not null,
  created_at  timestamptz not null default now()
);

-- Voor bestaande databases
alter table concerts add column if not exists why text;

-- Favoriete artiesten per lid (de app maakt dit ook zelf aan)
create table if not exists favorites (
  member_id int not null references members(id) on delete cascade,
  artist text not null,
  norm text not null,
  created_at timestamptz not null default now(),
  primary key (member_id, norm)
);
alter table concerts add column if not exists fav_checked_at timestamptz;

-- Inloggen per lid: geheim in de cookie, naam is uniek zodra iemand hem claimt (de app maakt dit ook zelf aan)
alter table members add column if not exists secret text;
alter table members add column if not exists claimed_at timestamptz;

-- Concerthistorie en woonplaats (de app maakt dit ook zelf aan)
create table if not exists attended (
  member_id int not null references members(id) on delete cascade,
  key text not null, artist text not null, date date not null,
  venue text, city text, country text, setlist_id text, url text,
  source text not null, concert_id text,
  created_at timestamptz not null default now(),
  primary key (member_id, key)
);
alter table members add column if not exists setlistfm_user text;
alter table members add column if not exists setlistfm_synced_at timestamptz;
alter table members add column if not exists city text;
alter table members add column if not exists max_travel int;

-- Gasten (+1) die iemand meeneemt (de app maakt dit ook zelf aan)
alter table rsvps add column if not exists guests int not null default 0;
alter table rsvps add column if not exists guest_names text;
alter table tickets add column if not exists guest boolean not null default false;
alter table tickets add column if not exists guest_name text;

-- Meldingen per soort uitzetten + dagelijkse radar-samenvatting (de app maakt dit ook zelf aan)
alter table members add column if not exists notify_off text[] not null default '{}';
alter table concerts add column if not exists radar_notified_at timestamptz;

-- Beoordelen (de app maakt dit ook zelf aan)
alter table attended add column if not exists rating int;
alter table attended add column if not exists review text;
alter table attended add column if not exists rated_at timestamptz;
alter table concerts add column if not exists review_asked_at timestamptz;

-- Meerdere apparaten per lid (de app maakt dit ook zelf aan)
create table if not exists devices (id serial primary key, member_id int not null references members(id) on delete cascade, secret text not null, label text, created_at timestamptz not null default now(), last_seen timestamptz not null default now());
create table if not exists link_codes (code text primary key, member_id int not null references members(id) on delete cascade, kind text not null, label text, secret text, created_at timestamptz not null default now(), expires_at timestamptz not null, approved_at timestamptz, used_at timestamptz);
create table if not exists link_attempts (ip text not null, at timestamptz not null default now());

-- Meldingenlogboek (de app maakt dit ook zelf aan)
create table if not exists push_log (id serial primary key, at timestamptz not null default now(), kind text, tag text, title text, body text, url text, target text, sent int not null default 0, people jsonb not null default '[]');

-- Concertdag en Ontdek (de app maakt dit ook zelf aan)
alter table concerts add column if not exists doors text;
alter table concerts add column if not exists support text;
alter table concerts add column if not exists support_time text;
alter table concerts add column if not exists main_time text;
alter table concerts add column if not exists end_time text;
alter table concerts add column if not exists day_note text;
alter table concerts add column if not exists day_notified_at timestamptz;
create table if not exists meetups (id serial primary key, concert_id text not null references concerts(id) on delete cascade, place text not null, at text, by_member int references members(id) on delete set null, created_at timestamptz not null default now());
create table if not exists meetup_answers (meetup_id int not null references meetups(id) on delete cascade, member_id int not null references members(id) on delete cascade, status text not null, note text, updated_at timestamptz not null default now(), primary key (meetup_id, member_id));
create table if not exists discover (id serial primary key, week date not null, artist text not null, norm text not null, because text, link text, created_at timestamptz not null default now(), unique (week, norm));
create table if not exists discover_weeks (week date primary key, notified_at timestamptz);

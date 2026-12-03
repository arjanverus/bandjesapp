// BandjesApp-bot: koppelt een apart WhatsApp-nummer aan de vriendengroep.
import makeWASocket, {
  useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers,
  BufferJSON, jidNormalizedUser, decryptPollVote, getAggregateVotesInPollMessage
} from 'baileys'
import qrcode from 'qrcode-terminal'
import pino from 'pino'
import { sql, upsertMember } from './db.js'
import { runJobs } from './jobs.js'
import { applyVote, handleLinks } from './votes.js'
import { RSVP_OPTIONS, BOUGHT_OPTIONS } from './text.js'

const GROUP = process.env.GROUP_JID
const WEB_URL = process.env.WEB_URL || ''
const AUTH_DIR = process.env.AUTH_DIR || './auth'
const DRY_RUN = process.env.DRY_RUN === '1' // niets versturen, alleen loggen
const logger = pino({ level: process.env.LOG_LEVEL || 'warn' })
const log = (...a) => console.log(new Date().toISOString(), ...a)

const toJson = (obj) => JSON.parse(JSON.stringify(obj, BufferJSON.replacer))
const fromJson = (obj) => JSON.parse(JSON.stringify(obj), BufferJSON.reviver)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const jitter = (min, max) => min + Math.random() * (max - min)

let sock
let jobTimer

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
  const { version } = await fetchLatestBaileysVersion()
  sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.macOS('Desktop'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    getMessage: async (key) => {
      const [row] = await sql`select message from wa_messages where id = ${key.remoteJid + ':' + key.id}`
      return row ? fromJson(row.message).message : undefined
    }
  })
  sock.ev.on('creds.update', saveCreds)

  if (process.env.PAIR_PHONE && !sock.authState.creds.registered) {
    await sleep(3000)
    const code = await sock.requestPairingCode(process.env.PAIR_PHONE.replace(/\D/g, ''))
    log(`Koppelcode: ${code}  (WhatsApp > Gekoppelde apparaten > Koppelen met telefoonnummer)`)
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && !process.env.PAIR_PHONE) {
      log('Scan deze QR-code met WhatsApp op de bot-telefoon (Gekoppelde apparaten):')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      log(`Verbonden als ${sock.user?.id}`)
      if (!GROUP) log('GROUP_JID is nog niet ingesteld. Draai `npm run groups` om de ID van de groep te vinden.')
      scheduleJobs()
    }
    if (connection === 'close') {
      clearTimeout(jobTimer)
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        log('Uitgelogd door WhatsApp. Verwijder de map auth/ en koppel opnieuw.')
        process.exit(1)
      }
      log(`Verbinding weg (${code ?? 'onbekend'}), opnieuw verbinden...`)
      setTimeout(start, 5000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      try { await onMessage(msg) } catch (e) { log('fout bij bericht:', e) }
    }
  })
}

// --- versturen -------------------------------------------------------------

const wa = {
  async sendText(text, mentions = []) {
    if (DRY_RUN || !GROUP) return log(`[niet verstuurd]\n${text}`)
    await sock.sendPresenceUpdate('composing', GROUP)
    await sleep(jitter(1500, 4000))
    const sent = await sock.sendMessage(GROUP, { text, mentions })
    await sock.sendPresenceUpdate('paused', GROUP)
    await remember(sent)
    return sent
  },
  async sendPoll(concert, kind) {
    const values = kind === 'rsvp' ? RSVP_OPTIONS : BOUGHT_OPTIONS
    const name = kind === 'rsvp' ? `${concert.artist}: ga je mee?` : `${concert.artist}: kaarten gekocht?`
    if (DRY_RUN || !GROUP) return log(`[poll niet verstuurd] ${name}`)
    await sleep(jitter(1000, 2500))
    const sent = await sock.sendMessage(GROUP, { poll: { name, values, selectableCount: kind === 'rsvp' ? values.length : 1 } })
    await remember(sent)
    await sql`insert into polls (msg_id, chat_jid, concert_id, kind, message)
              values (${sent.key.id}, ${GROUP}, ${concert.id}, ${kind}, ${sql.json(toJson(sent))})`
    return sent
  }
}

async function remember(msg) {
  if (!msg?.key?.id) return
  await sql`insert into wa_messages (id, message) values (${msg.key.remoteJid + ':' + msg.key.id}, ${sql.json(toJson(msg))})
            on conflict (id) do nothing`
}

// --- ontvangen -------------------------------------------------------------

function textOf(m) {
  return m?.conversation || m?.extendedTextMessage?.text || m?.imageMessage?.caption || m?.videoMessage?.caption || ''
}

async function onMessage(msg) {
  const jid = msg.key.remoteJid
  if (!GROUP || jid !== GROUP || msg.key.fromMe || !msg.message) return
  const sender = { jid: msg.key.participant, alt: msg.key.participantAlt, name: msg.pushName }
  const member = await upsertMember(sender)
  if (member?.opted_out) return

  const pu = msg.message.pollUpdateMessage
  if (pu) return onVote(msg, pu, member)

  const text = textOf(msg.message)
  if (/https?:\/\//i.test(text)) {
    await handleLinks({ text, sender, wa, webUrl: WEB_URL, log })
  }
}

async function onVote(msg, pu, member) {
  const ck = pu.pollCreationMessageKey
  const [poll] = await sql`select * from polls where msg_id = ${ck.id}`
  if (!poll) return
  const creation = fromJson(poll.message)
  const pollEncKey = creation.message?.messageContextInfo?.messageSecret
  if (!pollEncKey) return log('poll zonder messageSecret, stem overgeslagen')

  // WhatsApp gebruikt telefoonnummer- of LID-adressen; probeer de combinaties.
  const creators = [sock.user?.id, sock.user?.lid].filter(Boolean).map(jidNormalizedUser)
  const voters = [msg.key.participant, msg.key.participantAlt].filter(Boolean).map(jidNormalizedUser)
  let vote = null
  for (const pollCreatorJid of creators) {
    for (const voterJid of voters) {
      try {
        vote = decryptPollVote(pu.vote, { pollEncKey, pollCreatorJid, pollMsgId: ck.id, voterJid })
        break
      } catch {}
    }
    if (vote) break
  }
  if (!vote) return log(`stem van ${member?.name} niet te ontcijferen`)

  const choices = getAggregateVotesInPollMessage({
    message: creation.message,
    pollUpdates: [{ pollUpdateMessageKey: msg.key, vote }]
  }).filter((o) => o.voters.length).map((o) => o.name)
  log(`stem ${member?.name} op ${poll.concert_id} (${poll.kind}): ${choices.join(', ') || '(ingetrokken)'}`)
  await applyVote({ poll, member, choices, wa, webUrl: WEB_URL })
}

// --- planning --------------------------------------------------------------

function scheduleJobs() {
  clearTimeout(jobTimer)
  const tick = async () => {
    try {
      const r = await runJobs(wa, { webUrl: WEB_URL, log })
      if (!r.quiet && Object.values(r).some(Boolean)) log('taken:', r)
    } catch (e) {
      log('fout in taken:', e)
    }
    jobTimer = setTimeout(tick, jitter(4, 7) * 60_000) // elke 4 à 7 minuten
  }
  jobTimer = setTimeout(tick, 15_000)
}

start()

// Toont de groepen van het botnummer, zodat je GROUP_JID kunt invullen.
import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, Browsers } from 'baileys'
import qrcode from 'qrcode-terminal'
import pino from 'pino'

const { state, saveCreds } = await useMultiFileAuthState(process.env.AUTH_DIR || './auth')
const { version } = await fetchLatestBaileysVersion()
const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: Browsers.macOS('Desktop') })
sock.ev.on('creds.update', saveCreds)
sock.ev.on('connection.update', async ({ connection, qr }) => {
  if (qr) qrcode.generate(qr, { small: true })
  if (connection === 'open') {
    const groups = await sock.groupFetchAllParticipating()
    for (const g of Object.values(groups)) console.log(`${g.id}  ${g.subject}  (${g.participants.length} leden)`)
    process.exit(0)
  }
})

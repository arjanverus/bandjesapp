# BandjesApp

Een meelezende helper voor de WhatsApp-groep waarin we elkaar op concerten wijzen.

- **Presale-melding**: 7 dagen voor de (pre)sale komt er een bericht met een poll "ga je mee?".
- **Aanmelden**: via de poll in WhatsApp (Ik ga mee / Misschien / Ik kan kaarten halen / Ik ga niet) of op de webpagina.
- **Verkoopdag**: op de dag van de verkoop tagt de bot wie kaarten kan halen, en vraagt met een poll of het gelukt is.
- **Kaartjes bijhouden**: op de webpagina geef je aan voor wie je kaarten hebt gekocht. Kan iemand niet, dan zet die het kaartje op "over" en kan een ander het overnemen. De groep krijgt telkens een berichtje.
- **Reminder**: een week voor het concert staat in de groep wie er een kaartje heeft, en of er nog eentje over is.
- **Link delen**: plakt iemand een link naar een concert in de groep, dan zet de bot het op de lijst en start een poll.

## Hoe het in elkaar zit

```
Concertradar ──(dagelijks POST /api/import)──▶  web/  (Next.js op Vercel)  ◀──▶  Postgres  ◀──▶  bot/  (Baileys, draait 24/7)  ──▶  WhatsApp-groep
```

| Map    | Wat                                                                                   | Waar het draait |
|--------|---------------------------------------------------------------------------------------|-----------------|
| `web/` | Webpagina voor de groep, plus `/api/import` voor de Concertradar                      | Vercel (gratis Hobby-plan) |
| `bot/` | WhatsApp-bot op een apart nummer: meldingen, polls, stemmen, links                    | Je Mac, een Raspberry Pi of een kleine VPS |
| `db/`  | `schema.sql`, gedeeld door beide                                                      | Neon / Supabase / elke Postgres |

De webapp verstuurt zelf niets naar WhatsApp: hij zet berichten in de tabel `outbox`, en de bot plaatst ze in de groep. Ligt de bot eruit, dan werkt de webpagina gewoon door.

> **Let op:** de bot gebruikt [Baileys](https://github.com/WhiskeySockets/Baileys), een onofficiële WhatsApp-koppeling. Dat mag volgens de voorwaarden van WhatsApp niet, en het botnummer kan geblokkeerd worden. Gebruik dus **nooit je eigen nummer**, maar een apart prepaid nummer. Houd het rustig: de bot stuurt alleen berichten tussen 09:00 en 22:00 en hooguit een paar per ronde.

## Installatie

Je hebt nodig: Node.js 20.12 of nieuer, een Vercel-account, en een oude telefoon met een apart prepaid nummer waarop WhatsApp staat.

### 1. Database

1. Ga in Vercel naar **Storage → Create Database → Neon (Postgres)** en koppel hem aan het project (of maak een gratis database bij [neon.tech](https://neon.tech)).
2. Kopieer de connection string (`DATABASE_URL`).
3. Maak de tabellen aan:
   ```bash
   cd web
   npm install
   npx vercel link
   npx vercel env pull .env.local --environment=production   # of: cp .env.example .env.local en zelf invullen
   npm run db:init
   ```
   Voor `GROUP_KEY` en `IMPORT_TOKEN` kun je `openssl rand -hex 16` gebruiken.

### 2. Webapp op Vercel

1. Importeer deze repo in Vercel en zet **Root Directory** op `web`.
2. Zet de environment variables `DATABASE_URL`, `GROUP_KEY` en `IMPORT_TOKEN`.
3. Deploy. De link voor de groep is `https://<jouw-app>.vercel.app/join?k=<GROUP_KEY>`.

Lokaal testen: `npm run dev` in `web/` en open `http://localhost:3000/join?k=<GROUP_KEY>`.

### 3. Concertradar aanleveren

De lijst uit de Concertradar gaat via een POST naar de webapp:

```bash
node web/scripts/push-concertradar.js concerts.json https://<jouw-app>.vercel.app <IMPORT_TOKEN>
```

Dit kan de dagelijkse Concertradar-run doen. Concerten met categorie "buiten bereik" worden overgeslagen. Wat je in de webapp of via een link toevoegt, wordt niet overschreven.

### 4. De bot

```bash
cd bot
npm install
cp .env.example .env     # DATABASE_URL, WEB_URL, GROUP_KEY
npm run groups           # scan de QR-code met de bot-telefoon, je ziet daarna alle groepen
```

1. Laat eerst een beheerder van de vriendengroep het botnummer **toevoegen aan de groep**, en vertel iedereen wat de bot doet.
2. Zet de ID van de groep (eindigt op `@g.us`) als `GROUP_JID` in `.env`.
3. Start de bot: `npm start`. Wil je eerst kijken wat hij zou sturen, gebruik dan `DRY_RUN=1 npm start`.

Liever een koppelcode dan een QR-code? Zet `PAIR_PHONE=316xxxxxxxx` in `.env` en kies op de bot-telefoon **Gekoppelde apparaten → Koppelen met telefoonnummer**.

De inlog wordt bewaard in `bot/auth/`. Deel die map nooit en zet hem niet in git.

#### Linkherkenning

De bot leest eerst de gestructureerde gegevens op de pagina (schema.org `Event`), die Ticketmaster, Live Nation en de meeste zalen meesturen. Staat die er niet op, dan vraagt hij het aan Claude als `ANTHROPIC_API_KEY` is ingesteld (anders slaat hij de link over). Social-media- en Spotify-links negeert hij.

#### Altijd aan laten staan

Op je Mac kan het met `caffeinate -i npm start` in een terminal. Netter is [pm2](https://pm2.keymetrics.io):

```bash
npm install -g pm2
pm2 start npm --name bandjesbot -- start
pm2 save && pm2 startup
```

Op een Raspberry Pi of VPS werkt hetzelfde.

## Privacy

- De bot slaat **geen gesprekken** op. Hij bewaart alleen: naam en WhatsApp-ID van wie iets zegt, stemmen, kaartjes, en links die op een concert lijken.
- Wil iemand er niet in? Zet `opted_out = true` bij die persoon in de tabel `members`, dan negeert de bot die persoon.
- De webpagina is alleen te openen via de geheime groepslink.

## Testen

```bash
cd bot && npm test    # heeft een lokale Postgres nodig, zie .env.test
```

## Instellingen (bot)

| Variabele        | Standaard | Betekenis |
|------------------|-----------|-----------|
| `ANNOUNCE_DAYS`  | 7         | Zoveel dagen voor de (pre)sale komt de melding |
| `REMINDER_DAYS`  | 7         | Zoveel dagen voor het concert komt de reminder |
| `CLAUDE_MODEL`   | `claude-opus-5-5` | Model voor linkherkenning |
| `DRY_RUN`        | –         | `1` = niets versturen, alleen loggen |

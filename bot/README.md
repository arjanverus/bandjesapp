# WhatsApp-bot (optioneel)

**Dit heb je niet nodig.** De BandjesApp werkt helemaal zelfstandig als web-app met pushmeldingen (zie de [README](../README.md) in de hoofdmap).

Deze bot is een extra: hij zit als lid in de WhatsApp-groep en plaatst daar dezelfde meldingen, met WhatsApp-polls ("ga je mee?", "kaarten gekocht?"). Ook herkent hij links die iemand in de groep deelt.

> **Let op:** de bot gebruikt [Baileys](https://github.com/WhiskeySockets/Baileys), een onofficiële WhatsApp-koppeling. Volgens de voorwaarden van WhatsApp mag dat niet, en het botnummer kan geblokkeerd worden. Gebruik **nooit je eigen nummer**, maar een apart prepaid nummer.

## Wat je nodig hebt

- Een apart nummer met WhatsApp, op een oude telefoon of in de Android-emulator. De telefoon hoeft niet continu aan te staan, maar wel af en toe, anders wordt de koppeling na ongeveer 14 dagen verbroken.
- Een computer waarop de bot 24/7 draait, zoals je Mac, een Raspberry Pi of een kleine VPS. Op Vercel kan dat niet: de bot houdt een vaste verbinding open.
- Dezelfde database als de web-app.

## Installatie

```bash
cd bot
npm install
cp .env.example .env     # DATABASE_URL, WEB_URL, GROUP_KEY (dezelfde als in Vercel)
npm run groups           # scan de QR-code met de bot-telefoon; je ziet daarna alle groepen
```

1. Laat een beheerder van de groep het botnummer **toevoegen aan de groep**, en vertel iedereen wat de bot doet.
2. Zet de ID van de groep (die eindigt op `@g.us`) als `GROUP_JID` in `.env`.
3. Kijk eerst wat hij zou versturen: `DRY_RUN=1 npm start`. Ziet dat er goed uit, start hem dan met `npm start`.

Liever een koppelcode dan een QR-code? Zet `PAIR_PHONE=316xxxxxxxx` in `.env` en kies op de bot-telefoon **Gekoppelde apparaten → Koppelen met telefoonnummer**.

De inlog staat in `bot/auth/`. Deel die map nooit en zet hem niet in git.

### Altijd aan laten staan

```bash
npm install -g pm2
pm2 start npm --name bandjesbot -- start
pm2 save && pm2 startup
```

## Samen met de web-app

- Bot en web-app delen de database. Wat in de app gebeurt, zoals kaartjes kopen of overnemen, plaatst de bot ook in de groep.
- De melding "binnenkort in de verkoop", de verkoopdag en de reminder gaan **één keer** de deur uit: als pushmelding of als groepsbericht, afhankelijk van wie het eerst is. Draai je de bot, zet dan eventueel de cron in `web/vercel.json` uit als je deze meldingen alleen in de groep wilt.
- De bot stuurt alleen berichten tussen 09:00 en 22:00.

## Privacy

- De bot slaat **geen gesprekken** op. Hij bewaart alleen de naam en het WhatsApp-ID van wie iets zegt, stemmen, kaartjes, en links die op een concert lijken.
- Wil iemand er niet in? Zet `opted_out = true` bij die persoon in de tabel `members`.

## Instellingen

| Variabele | Standaard | Betekenis |
|---|---|---|
| `GROUP_JID` | – | ID van de WhatsApp-groep |
| `WEB_URL` | – | adres van de web-app, voor links in berichten |
| `GROUP_KEY` | – | zelfde als in Vercel; links in de groep loggen dan meteen in |
| `ANNOUNCE_DAYS` | 7 | zoveel dagen voor de (pre)sale komt de melding |
| `REMINDER_DAYS` | 7 | zoveel dagen voor het concert komt de reminder |
| `ANTHROPIC_API_KEY` | – | linkherkenning als een pagina geen gestructureerde data heeft |
| `DRY_RUN` | – | `1` = niets versturen, alleen loggen |

## Testen

```bash
npm test    # heeft een lokale Postgres nodig, zie .env.test
```

# BandjesApp

Een app voor onze vriendengroep om concerten samen te regelen: wie gaat er mee, wie haalt kaarten, voor wie zijn ze, en wie neemt een kaartje over als iemand toch niet kan.

De BandjesApp is een **web-app** die je op je beginscherm zet, net als een gewone app, en die je **pushmeldingen** stuurt. Het gesprek zelf blijft gewoon in de WhatsApp-groep.

> Er staat ook een optionele WhatsApp-bot in deze repo (`bot/`). Die heb je **niet** nodig. Zie [bot/README.md](bot/README.md) als je hem toch wilt gebruiken.

## Wat de app doet

| Wanneer | Melding | Aan wie |
|---|---|---|
| 7 dagen voor de (pre)sale | "Binnenkort in de verkoop, ga je mee?" | iedereen |
| Ochtend van de verkoopdag | "Vandaag kaarten voor …" | wie "mee" zei; wie kaarten kan halen krijgt een eigen bericht |
| Iemand registreert kaartjes | "… heeft 3 kaarten voor …" | wie meegaat of twijfelt, en voor wie ze zijn |
| Iemand kan toch niet | "Kaartje over, wie neemt het?" | iedereen |
| Iemand neemt een kaartje over | "… neemt het kaartje over" | de koper |
| Een week voor het concert | wie er een kaartje heeft | wie gaat of een kaartje heeft |
| Iemand voegt een concert toe | "… zette … op de lijst" | iedereen |

In de app zelf kun je:

- aangeven of je meegaat, misschien meegaat, of kaarten kunt halen;
- kaartjes registreren en zeggen voor wie ze zijn;
- een kaartje op "over" zetten, of een kaartje van een ander overnemen;
- een concert toevoegen door een link te plakken. De app zoekt dan zelf artiest, datum, zaal en verkoopstart op.

De concertlijst komt dagelijks uit de Concertradar.

## Hoe het in elkaar zit

```
Concertradar ──(dagelijks)──▶  web-app op Vercel  ◀──▶  Postgres (Neon)
                                    │
                                    └──▶ pushmeldingen naar telefoons
```

- `web/`: de app (Next.js), draait op Vercel.
- `db/schema.sql`: de tabellen.
- Een dagelijkse Vercel Cron-job (`web/vercel.json`) verstuurt rond 09:00 de geplande meldingen. De meldingen over kaartjes gaan direct.

## Installatie

Je hebt nodig: een Vercel-account en Node.js 20.12 of nieuer op je Mac.

### 1. Project en database

1. Importeer deze repo in Vercel en zet **Root Directory** op `web`.
2. Ga in het project naar **Storage → Create Database → Neon** en koppel de database. Vercel zet dan zelf `DATABASE_URL` klaar.
3. Maak de tabellen aan. Het makkelijkst gaat dat zo: open de database in Neon, ga naar de **SQL Editor**, plak de inhoud van `db/schema.sql` en klik op **Run**.

### 2. Instellingen

Maak de sleutels aan op je Mac:

```bash
openssl rand -hex 16                 # draai dit 3 keer: voor GROUP_KEY, IMPORT_TOKEN en CRON_SECRET
npx web-push generate-vapid-keys     # geeft VAPID_PUBLIC_KEY en VAPID_PRIVATE_KEY
```

Zet ze in Vercel onder **Settings → Environment Variables** en doe daarna een **Redeploy**:

| Variabele | Waarvoor |
|---|---|
| `DATABASE_URL` | staat er al door Neon |
| `GROUP_KEY` | geheime sleutel in de groepslink |
| `IMPORT_TOKEN` | waarmee de Concertradar de lijst mag aanleveren |
| `CRON_SECRET` | beveiligt de dagelijkse meldingen |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | voor pushmeldingen |
| `VAPID_SUBJECT` | `mailto:` gevolgd door je e-mailadres |
| `ANTHROPIC_API_KEY` (optioneel) | linkherkenning als een pagina zelf geen concertgegevens meestuurt |

### 3. Concertlijst aanleveren

De Concertradar stuurt de lijst elke dag naar `https://<jouw-app>.vercel.app/api/import`. Handmatig gaat het zo:

```bash
curl -X POST https://<jouw-app>.vercel.app/api/import \
  -H "authorization: Bearer <IMPORT_TOKEN>" \
  -H "content-type: application/json" \
  --data-binary @concerts.json
```

Concerten die als "buiten bereik" zijn gemarkeerd, worden overgeslagen. Wat iemand zelf toevoegt, wordt nooit overschreven.

### 4. Delen met de groep

Deel deze link in de WhatsApp-groep:

```
https://<jouw-app>.vercel.app/join?k=<GROUP_KEY>
```

Zo installeert iedereen de app:

- **iPhone (iOS 16.4 of nieuer):** open de link in Safari, tik op **Deel → Zet op beginscherm**, open de app vanaf het beginscherm, kies je naam en tik bij Meldingen op **Zet aan**.
- **Android:** open de link in Chrome, kies **App installeren**, kies je naam en zet de meldingen aan. Op Android kun je links ook via **Delen → BandjesApp** toevoegen.

Je krijgt meteen een testmelding als het werkt.

## Privacy

- De app bewaart alleen namen, wie er meegaat, kaartjes en de concertlijst.
- De app is alleen te openen met de geheime groepslink. Lekt die uit, verander dan `GROUP_KEY` in Vercel en deel een nieuwe link.
- Wil iemand geen meldingen, dan zet die ze uit in de app.

## Lokaal ontwikkelen

```bash
cd web
npm install
cp .env.example .env.local     # vul DATABASE_URL en de sleutels in
npm run dev                    # open http://localhost:3000/join?k=<GROUP_KEY>
```

Een lokale Postgres werkt ook. Maak de tabellen aan met `npm run db:init`.

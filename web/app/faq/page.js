import { requireAccess } from '@/lib/auth'
import { CHANGELOG } from '@/lib/changelog'

export const metadata = { title: 'Hulp · BandjesApp' }

function Q({ q, children, open }) {
  return <details open={open}><summary>{q}</summary>{children}</details>
}

export default async function Faq() {
  await requireAccess()
  return (
    <div className="faq">
      <p className="kicker">Vragen?</p>
      <h1>Hulp & uitleg</h1>
      <p className="mute">Alles over de BandjesApp: installeren, meegaan, kaartjes en meldingen. Onderaan staat <a href="#nieuw">wat er nieuw is</a>.</p>

      <h2>📲 Installeren</h2>
      <Q q="Hoe zet ik de app op mijn iPhone?" open>
        <ol>
          <li>Open de groepslink in <b>Safari</b>.</li>
          <li>Tik onderin op <b>Deel</b> (vierkantje met pijl omhoog). Zie je die niet, tik dan eerst op <b>•••</b>.</li>
          <li>Kies <b>Zet op beginscherm</b> en tik op <b>Voeg toe</b>.</li>
          <li>Open de BandjesApp voortaan via het icoon op je beginscherm.</li>
        </ol>
        <p className="small mute">Een installeerknop zoals op Android kan op de iPhone niet: Apple staat dat websites niet toe. Meldingen werken op de iPhone alleen als de app op je beginscherm staat (iOS 16.4 of nieuwer).</p>
      </Q>
      <Q q="Hoe zet ik de app op mijn Android-telefoon?">
        <ol>
          <li>Open de groepslink in <b>Chrome</b>.</li>
          <li>Tik op <b>Installeer</b> in de app (bij Meldingen), of in Chrome op <b>⋮ → App installeren</b> / <b>Toevoegen aan startscherm</b>.</li>
        </ol>
        <p className="small mute">Meldingen werken op Android ook zonder installeren.</p>
      </Q>
      <Q q="Kan ik de app ook op mijn computer gebruiken?">
        <p>Ja, open de groepslink in je browser. In Chrome of Edge kun je hem via het installeericoon in de adresbalk ook als app installeren.</p>
      </Q>

      <h2>👋 Aan de slag</h2>
      <Q q="Hoe kom ik erin?">
        <p>Via de groepslink uit de WhatsApp-groep. Daarna vul je één keer je naam in. Je telefoon onthoudt je.</p>
      </Q>
      <Q q="Mijn naam is al in gebruik, wat nu?">
        <p>Elke naam kan maar door één persoon gebruikt worden. Ben jij het zelf, op een ander apparaat? Tik dan op <b>Vraag goedkeuring</b> en keur het goed op je andere apparaat, of log in met een koppelcode (zie hieronder). Ben je iemand anders, kies dan bijvoorbeeld je naam met de eerste letter van je achternaam.</p>
      </Q>
      <Q q="Ik wil de app ook op mijn iPad, laptop of nieuwe telefoon">
        <p>Ga op het apparaat waar je al bent ingelogd naar <b>Ik › Apparaten</b> en tik op <b>Toon koppelcode</b>. Scan de QR-code met je nieuwe apparaat, of open daar de app en kies <b>Ik heb een koppelcode</b>. De code werkt 10 minuten en maar één keer.</p>
        <p>Geen code bij de hand? Vul op het nieuwe apparaat gewoon je naam in. De app ziet dat die al bestaat en vraagt je andere apparaat om goedkeuring.</p>
        <p>Bij <b>Ik › Apparaten</b> zie je waar je bent ingelogd en kun je een apparaat afmelden. Telefoon kwijt? De beheerder kan een koppelcode voor je maken. Je aanmeldingen, kaartjes en favorieten blijven altijd bewaard.</p>
      </Q>

      <h2>🎸 Concerten</h2>
      <Q q="Waar komen de concerten vandaan?">
        <p>Onder <b>Radar</b> in het menu staan alle concerten. Bovenaan kun je filteren, bijvoorbeeld op <b>⭐ Mijn favorieten</b>. Elke avond rond 18:00 zet de Concertradar nieuwe concerten in de app: op basis van zaalagenda's, de favorieten van de groep, wat jullie al gezien hebben en ieders woonplaats. Bij elk concert staat waarom het leuk is.</p>
      </Q>
      <Q q="Hoe vind ik snel een concert?">
        <p>Typ in het zoekveld bovenaan de <b>Concert Radar</b> een artiest, zaal of stad. Met de knoppen eronder filter je op bijvoorbeeld <b>⭐ Favorieten</b>, <b>Met de groep</b>, <b>Nieuw</b>, <b>In de verkoop</b> of <b>Ik ga</b>. Zoeken en filteren werken samen.</p>
      </Q>
      <Q q="Wat staat er onder Nieuw toegevoegd?">
        <p>Concerten die iemand uit de groep de afgelopen week heeft toegevoegd, en wat de radar de afgelopen 3 dagen vond. Ze hebben het label <b>Nieuw</b>.</p>
      </Q>
      <Q q="Hoe ver vooruit kijkt de radar?">
        <p>Ongeveer anderhalf jaar: zaalagenda's, touraankondigingen en festivals van volgend jaar.</p>
      </Q>
      <Q q="Hoe voeg ik zelf een concert toe?">
        <p>Tik op <b>＋ Toevoegen</b> en plak de link van het concert (zaal, Ticketmaster…). De app leest de gegevens uit. Lukt dat niet, vul het dan met de hand in. Op je telefoon kun je ook vanuit een andere app via <b>Deel</b> een link naar de BandjesApp sturen. De groep krijgt een melding.</p>
      </Q>
      <Q q="Wat betekenen de knoppen bij een concert?">
        <ul>
          <li><b>Info & kaarten</b>: de concertpagina of kaartverkoop. Staat er <b>Zoek kaarten</b> of <b>Zaalagenda</b>, dan is er nog geen directe concertpagina.</li>
          <li><b>Alvast luisteren</b>: de artiest op Spotify.</li>
          <li><b>Zet in agenda</b>: het concert in je agenda.</li>
          <li><b>Wat spelen ze?</b>: de setlist van hun laatste show.</li>
          <li><b>📤 Deel</b>: stuur het concert naar WhatsApp of kopieer de link.</li>
          <li><b>☆ Favoriet</b> (rechtsboven): de artiest als favoriet bewaren, ook als je niet meegaat.</li>
        </ul>
      </Q>

      <Q q="Ik krijg een concertlink in WhatsApp, maar hij opent niet in de app">
        <p>Op de iPhone opent een link altijd in Safari, niet in de app op je beginscherm. Dat bepaalt Apple. Open de BandjesApp dan zelf en zoek op de artiest. Op Android opent de link meestal wel meteen in de app.</p>
      </Q>

      <h2>🤘 Meegaan</h2>
      <Q q="Hoe laat ik weten dat ik meega?">
        <p>Open het concert en tik op <b>Ik ga!</b>, <b>Misschien</b> of <b>Kan niet</b>. Vink <b>Ik kan kaarten halen</b> aan als jij op de verkoopdag kaarten kunt kopen voor de groep.</p>
      </Q>
      <Q q="Ik neem iemand mee die niet in de groep zit">
        <p>Kies bij <b>Ik neem iemand mee</b> hoeveel mensen (+1, +2…), vul eventueel in wie, en tik op <b>Ik ga!</b>. Je gasten tellen mee in de crew en wie kaarten koopt, ziet dat er voor jouw gasten ook kaartjes nodig zijn.</p>
      </Q>

      <Q q="Ik ga toch niet mee">
        <p>Tik op het concert op <b>Kan niet</b>. Had je al een kaartje, zet het dan over (zie Kaartjes).</p>
      </Q>

      <Q q="Waar spreken we af op de concertdag?">
        <p>In de week van een concert staat op de concertpagina een blok <b>Concertdag</b>. Daar zie je de tijden: deuren, voorprogramma, hoofdact en einde. Iedereen kan ze invullen of aanpassen. Bij <b>Waar spreken we af?</b> stel je een plek en tijd voor. Wie meegaat krijgt een melding en tikt op <b>Ik ben er</b>, <b>Ik kom later</b> of <b>Direct naar de zaal</b>. Op de dag zelf krijg je 's ochtends een seintje.</p>
      </Q>

      <h2>🎫 Kaartjes</h2>
      <Q q="Ik heb kaarten gekocht, hoe registreer ik dat?">
        <p>Open het concert, tik op <b>Ik heb kaarten gekocht</b> en vink aan voor wie ze zijn, ook gasten. Heb je er meer gekocht dan nodig, vul dan <b>Extra kaartjes</b> in. De groep krijgt een melding.</p>
      </Q>
      <Q q="Ik kan toch niet, wat doe ik met mijn kaartje?">
        <p>Tik bij je kaartje op <b>Kan niet, zet over</b>. Iedereen krijgt een melding en wie wil, tikt op <b>Ik neem het!</b>. Regel het betalen en doorsturen daarna samen.</p>
      </Q>

      <h2>⭐ Beoordelen</h2>
      <Q q="Hoe geef ik een concert een cijfer?">
        <p>Open een concert dat geweest is en tik bij <b>Hoe was het?</b> op 1 tot 5 sterren. Daarna kun je er een korte zin bij schrijven. Oudere concerten beoordeel je bij <b>Al gezien</b>. De dag na een concert vraagt de app het je ook met een melding.</p>
      </Q>
      <Q q="Wie ziet mijn cijfer?">
        <p>De hele groep. Op de concertpagina staan ieders sterren en reviews, met het groepsgemiddelde. Je beste concerten staan bij <b>Jouw toppers</b> op je Ik-pagina.</p>
      </Q>
      <Q q='Wat betekent "★★★★★ van Joost" in de radar?'>
        <p>Iemand uit de groep gaf die band eerder 4 of 5 sterren. Een goede tip dus.</p>
      </Q>

      <h2>🙋 Jouw pagina</h2>
      <Q q="Wat doen favoriete artiesten?">
        <p>Zet op je Ik-pagina je favoriete artiesten. Komt er een concert van een van hen in de app, dan krijg jij een eigen melding, en de Concertradar zoekt er gericht naar.</p>
      </Q>
      <Q q="Wat is Ontdek?">
        <p>Elke week zet de Concertradar 5 artiesten in de app die lijken op de favorieten van de groep. Je vindt ze bij <b>🎧 Ontdek deze week</b> in de Concert Radar. Tik op <b>Luister</b> om ze op Spotify te horen, of op <b>＋ Favoriet</b> als je ze goed vindt. Speelt zo'n artiest binnenkort, dan staat dat erbij.</p>
      </Q>
      <Q q="Kan ik favorieten van anderen overnemen?">
        <p>Ja. Op je Ik-pagina staat <b>Favorieten van de rest</b>. Tik op ＋ bij een artiest en hij staat ook bij jouw favorieten. Hoe je een naam spelt maakt niet uit: "nick cave" en "Nick Cave" tellen als één.</p>
      </Q>
      <Q q="Hoe zet ik concerten die ik al gezien heb erin?">
        <p>Ga naar <b>Al gezien</b>. Heb je een setlist.fm-account, vul dan je gebruikersnaam in: al je "I was there"-concerten komen erin en worden elke dag bijgewerkt. Je kunt ook zoeken op artiest, jaar en stad en op <b>Ik was erbij</b> tikken, of het met de hand toevoegen. Concerten waar je via de app een kaartje voor had, komen er na afloop vanzelf bij. Bij <b>Samen gezien</b> zie je met wie je het vaakst ging.</p>
      </Q>
      <Q q="Waarom vraagt de app mijn woonplaats?">
        <p>Zodat de Concertradar ook concerten vindt die voor jou goed bereikbaar zijn, niet alleen rond Diemen.</p>
      </Q>
      <Q q="Hoe krijg ik al mijn concerten in mijn agenda?">
        <p>Tik op je Ik-pagina op <b>Abonneer in Agenda</b>. Elk concert waar je <b>Ik ga!</b> op zegt, komt er vanzelf in te staan.</p>
      </Q>

      <h2>🔔 Meldingen</h2>
      <Q q="Wanneer krijg ik een melding?" open>
        <p><b>Elke ochtend rond 9:00</b>:</p>
        <ul>
          <li>🎟️ Een presale of voorverkoop start <b>binnen 7 dagen</b>.</li>
          <li>⏰ <b>Vandaag start de verkoop</b> van een concert waar mensen mee willen en nog niemand kaartjes heeft. Wie kaarten kan halen, krijgt de oproep.</li>
          <li>🎉 <b>Op de concertdag</b>: "Vanavond: …", met waar jullie afspreken.</li>
          <li>🎧 <b>Eén keer per week</b>: nieuwe artiesten bij Ontdek.</li>
          <li>📅 <b>Een week voor het concert</b>: reminder met wie er een kaartje heeft. Zijn er kaartjes over, dan krijgt de rest een seintje.</li>
          <li>🤘 <b>De dag na het concert</b>: "Hoe was het?", als je er een kaartje voor had of Ik ga! zei.</li>
        </ul>
        <p><b>Rond 18:00</b>, na de radar:</p>
        <ul>
          <li>⭐ Er is een nieuw concert van een van <b>jouw favorieten</b>.</li>
          <li>📡 Eén <b>samenvatting</b> als de radar nieuwe concerten vond.</li>
        </ul>
        <p><b>Meteen</b>, als iemand iets doet:</p>
        <ul>
          <li>🎫 Iemand heeft kaartjes gekocht (voor jou, of voor een concert waar je mee wilde).</li>
          <li>🔁 Iemand kan niet en zet een kaartje over.</li>
          <li>✅ Iemand neemt jouw kaartje over.</li>
          <li>🎸 Iemand zet een nieuw concert op de lijst.</li>
          <li>📍 Iemand stelt een afspreekplek voor bij een concert waar jij heen gaat.</li>
          <li>🔐 Een nieuw apparaat wil inloggen met jouw naam. Keur alleen goed als jij het zelf bent.</li>
        </ul>
        <p className="small mute">Van je eigen acties krijg je geen melding, en elke melding komt maar één keer. Op je Ik-pagina kun je bij <b>Welke meldingen wil je krijgen?</b> elke soort apart aan- of uitzetten.</p>
      </Q>
      <Q q="Hoe zet ik meldingen aan?">
        <p>Ga naar je Ik-pagina en tik bij Meldingen op <b>Zet aan</b>, en sta het toe. Met <b>Test</b> krijg je meteen een proefmelding. Op de iPhone moet de app eerst op je beginscherm staan.</p>
      </Q>
      <Q q="Ik krijg geen meldingen">
        <ul>
          <li>iPhone: open de app via het icoon op je beginscherm (niet in Safari) en kijk bij <b>Instellingen → Meldingen → BandjesApp</b>.</li>
          <li>Android: tik in Chrome op het slotje naast het adres → <b>Machtigingen → Meldingen</b>.</li>
          <li>Staat Focus of Niet storen aan? Dan komen meldingen stil binnen.</li>
          <li>Tik op je Ik-pagina op <b>Test</b> om te kijken of het werkt.</li>
        </ul>
      </Q>

      <h2>🔒 Privacy</h2>
      <Q q="Wie ziet wat?">
        <p>Alleen mensen met de groepslink kunnen in de app. Binnen de groep ziet iedereen wie er meegaat, wie welk kaartje heeft, ieders favorieten en wie samen naar concerten ging. Je persoonlijke link, je koppelcodes en je agenda-link zijn van jou alleen: deel die niet.</p>
      </Q>
      <Q q="Blijven mijn gegevens bewaard als de app wordt bijgewerkt?">
        <p>Ja. Bij updates komt er alleen iets bij. Je aanmeldingen, kaartjes, favorieten, cijfers en concerthistorie blijven staan.</p>
      </Q>
      <Q q="Wie kan zien welke meldingen ik krijg?">
        <p>Alleen de beheerder. Die ziet per melding wie hem kreeg, of wie die soort heeft uitgezet, zodat hij kan helpen als meldingen niet aankomen. Het logboek wordt na 90 dagen gewist.</p>
      </Q>
      <Q q="Iemand anders probeert in te loggen met mijn naam">
        <p>Tik op <b>Weigeren</b>. Bij <b>Ik › Apparaten</b> zie je waar je bent ingelogd en kun je een onbekend apparaat afmelden.</p>
      </Q>

      <h2 id="nieuw">✨ Wat is nieuw</h2>
      <ul className="changelog">
        {CHANGELOG.map((d) => (
          <li key={d.date}>
            <b>{new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d.date + 'T12:00:00Z'))}</b>
            <ul>{d.items.map((t) => <li key={t}>{t}</li>)}</ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

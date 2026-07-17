# Forberedelse til Loomis Pay-møde (2026-07-14)

## Baggrund
Jeres kiosk (v1, færdig 2026-07-09) har betaling bygget som en bevidst "stub" bag et `PaymentProvider`-interface — ordrer går `pending_payment → paid`, men der er ikke koblet en rigtig betalingsudbyder på endnu. Loomis Pay er den udbyder, I vil demonstrere for. Dette møde handler formentlig om at aftale, hvordan den rigtige integration skal se ud.

## De to links, han har sendt

### 1. https://docs.teller.loomispay.com/index.html — Loomis Pays egen API ("Teller")
Dette er reelt Loomis Pays betalings-platform, version 1.45.1. Den tilbyder flere måder at integrere på:
- **PayLink** — betalingslinks (kunden betaler via et link, fx til online/afstands-betaling)
- **Teller Wired Integration** — direkte integration mod en fysisk betalingsterminal (det mest relevante for en kiosk-opstilling, hvor kunden betaler ved skærmen)
- **Teller SDK** (v3.x nyeste, v2.x legacy) — softwareudviklingskit til dybere integration
- Et "Printer Module" — så terminalen kan printe kvittering

**Dette er højst sandsynligt det, I reelt skal bruge** til at erstatte jeres betalings-stub. "Wired Integration" lyder som den rigtige model for en fysisk kiosk-tablet med en tilkoblet betalingsterminal.

### 2. https://api.kasseservice.no/docs/ — Duell Kasseservice: Loomis Pays POS-integration (bekræftet af dig)
Du har bekræftet: dette **er** Loomis Pays egen integration til POS-systemer (kasseapparater) — altså den måde deres betalingsterminal "taler sammen" med et kassesystem som Duell, så en betaling og en ordre bliver til ét samlet regnskabsbilag (kvittering, Z-rapport, moms osv.). Det er formentlig sendt som **eksempel på, hvordan jeres kiosk skal "opføre sig" som et kassesystem** i deres øjne — ikke noget I skal bygge mod Duell specifikt, men et billede på det datamønster (ordrer → betaling → regnskab), som Loomis Pay forventer fra en POS-lignende kunde.

## Ordliste — buzzwords du støder på, forklaret på almindeligt dansk

| Buzzword | Hvad det betyder |
|---|---|
| **POS (Point of Sale)** | Selve "kassesystemet" — det system der registrerer ordrer, betaling og laver kvitteringer. Jeres kiosk er teknisk set en POS. |
| **Terminal-integration / "Wired Integration"** | At jeres kiosk-app er direkte forbundet (kablet eller netværk) til en fysisk betalingsterminal, så I kan sige "træk 149 kr" fra jeres app, og terminalen håndterer selve kortbetalingen. |
| **SDK (Software Development Kit)** | En færdig "værktøjskasse" med kode, man bygger integrationen ind i sin egen app med — modsat at skulle skrive alt fra bunden. |
| **API (Application Programming Interface)** | Måden to systemer "taler sammen" på — fx hvordan jeres kiosk beder Loomis Pay om at starte en betaling. |
| **Webhook / callback** | Loomis Pay's måde at "ringe tilbage" til jeres system på, når noget sker (fx "betaling gennemført"), i stedet for at I skal sidde og spørge hele tiden om det er færdigt. |
| **Sandbox / test-miljø** | Et "legetøjs"-miljø hvor I kan teste hele betalingsflowet med falske penge, inden I rører ved rigtige kort og rigtige penge. |
| **Z-rapport** | Den daglige "kasseopgørelse" — et lovkrav i mange lande om at kunne dokumentere dagens samlede salg og moms, så SKAT/skattemyndigheden kan tjekke det. |
| **Journalisering / kasseapparat-krav** | Lovkrav om, at et kassesystem gemmer en uslettelig log af alle transaktioner — så man ikke kan "snyde" med bogføringen bagefter. |
| **PaymentProvider-interface** | Jeres eget tekniske udtryk (ikke Loomis Pays) — det "stik" i jeres kode, hvor en betalingsudbyder kan "plugges ind". I har bygget stikket, men ingen ledning i endnu. |

## Spørgsmål du bør stille til mødet (med eksempler, så du kan følge med i svaret)

1. **"Er Wired Integration den rigtige model for os?"**
   Eksempel: I har en tablet ved disken med en lille kortterminal ved siden af. Kunden trykker "betal" på skærmen, terminalen beder om kort/betaling, og jeres skærm skal vide, om det lykkedes. Spørg: er det den model ("Wired Integration"), eller vil de hellere have jer til at bruge PayLink (mere til betaling via link, fx hvis kunden betaler fra egen telefon)?

2. **"Kan vi teste uden fysisk hardware først?"**
   Eksempel: I vil gerne bygge og teste betalingsflowet i kode, før I står med en fysisk terminal i hånden. Spørg om der findes et sandbox/test-miljø med falske kort, så I kan udvikle uden at skulle købe hardware med det samme.

3. **"Hvordan får vores system besked om, at betalingen er gennemført?"**
   Eksempel: Kunden betaler ved terminalen — hvordan ved jeres kiosk-skærm det, så den kan vise "Tak for din ordre" og sende den videre til køkkenet? Spørg konkret om det er et webhook/callback, eller om jeres app selv skal "spørge" terminalen om status.

4. **"I sendte Duell-dokumentationen — skal vi bygge noget, der matcher det mønster?"**
   Eksempel: Duell-API'et har ting som Z-rapporter og moms indbygget. Spørg direkte: "Forventer I, at vores kiosk selv kan lave Z-rapporter og håndtere moms, ligesom Duell gør — eller klarer jeres terminal/system det for os?"

5. **"Er der danske lovkrav om kasseapparat-journalisering, vi skal opfylde?"**
   Eksempel: I Norge findes der som bekendt sådanne krav (deraf Duell-eksemplet). Spørg om det samme gælder i Danmark for Burger Klubben, og om Loomis Pay's løsning dækker det, eller om det er noget I selv skal bygge.

6. **"Hvad skal vi bruge for at komme i gang med en test-integration?"**
   Eksempel: Spørg konkret efter: en test/sandbox-konto, adgangsnøgler (credentials/API-nøgler), og hvilken dokumentation/kontaktperson I skal bruge, hvis I sidder fast under udvikling.

7. **"Hvad koster det, og hvordan tjener I penge på det?"**
   Eksempel: Betaler I et fast gebyr pr. transaktion (transaction fee), et månedligt abonnement, eller en kombination? Vigtigt at kende, før I lover Burger Klubben en pris.

## Er det noget, du selv skal kunne demonstrere?
Ikke nødvendigvis til dette møde — det lyder som et afklaringsmøde om, hvilken integrationsvej I skal vælge. Men det er en god idé at kunne vise jeres nuværende `PaymentProvider`-interface og forklare, at det er bygget til nemt at kunne "plugge" en udbyder ind — det viser, at I er teknisk klar til at koble Loomis Pay på, så snart I har aftalt hvilken model (Wired/PayLink/SDK) der passer bedst.

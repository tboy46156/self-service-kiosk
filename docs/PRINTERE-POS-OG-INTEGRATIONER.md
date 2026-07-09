# Bonprintere, POS-systemer og andre integrationer
*Skrevet 7. juli 2026 — svar på Yusufs spørgsmål: "Er det for sent at tilføje?"*

## Det korte svar
**Nej, det er ikke for sent — og der skal ikke laves noget om i den kode, der allerede er bygget.** Det er ikke held: det skyldes en bestemt måde, systemet er bygget på fra dag 1. Lad mig forklare den, for den er værd at forstå som ejer af produktet.

## Sådan skal du tænke på arkitekturen (ikke-teknisk forklaring)

Forestil dig systemet som en restaurant med **én central ordretavle** (databasen). Alt andet er "kunder" af den tavle:

- **Kiosken** SKRIVER ordrer på tavlen
- **Køkkenskærmen (KDS)** LÆSER tavlen og viser nye ordrer
- **Admin-panelet** læser og redigerer menuen bag tavlen

Det afgørende designvalg: Kiosken taler ALDRIG direkte til køkkenskærmen. Den skriver kun på tavlen, og alle andre kigger på tavlen. Det betyder, at **en ny "kigger" kan tilføjes uden at røre noget eksisterende**:

- **En bonprinter er bare endnu en kigger** — i stedet for at vise ordren på en skærm, printer den en bon. Samme tavle, samme data, ingen ændringer i kiosk, database eller køkkenskærm.
- Restauratøren kan så vælge i admin: **kun skærm**, **kun printer**, eller **begge dele**. Det bliver en indstilling, ikke en ombygning.

## Hvad kræver bonprinter-delen så, når vi når dertil?

Tre ting, alle *tilføjelser* (intet eksisterende laves om):

1. **Et print-modul** der formaterer en ordre som en bon (stor skrift, "UDEN LØG" fremhævet osv.)
2. **En lille "bro" i restauranten** — bonprintere (fx Epson, Star) sidder på restaurantens lokale netværk og taler et gammelt printersprog. Typisk løses det med en billig boks eller en app på køkken-tabletten, der lytter efter nye ordrer og sender dem til printeren. Det er standardløsningen i branchen — også for de store.
3. **En indstilling i admin**: skærm / printer / begge.

Realistisk omfang: ca. en halv til en hel dags byggetid, som en Etape 6 efter v1 — eller før piloten, hvis Burger Klubben kræver det.

## POS-systemer, reservationssystemer m.m.

Samme princip, med ét ekstra begreb: **adapter**. Vi har allerede ét eksempel indbygget fra start: betaling er bygget som et "stik" (PaymentProvider), hvor Loomis Pay — eller en hvilken som helst anden udbyder — kan klikkes på senere, uden at resten af systemet ved forskel.

- **POS-integration** (fx at ordrer fra kiosken lander i restaurantens eksisterende kassesystem): en adapter, der læser ordretavlen og "oversætter" til det pågældende POS-systems sprog. Omfanget afhænger helt af det enkelte POS-systems åbenhed — nogle har gode API'er (moderne cloud-POS'er), andre er lukkede og besværlige. Det vurderes pr. system, men *vores* side af stikket er klar.
- **Reservationssystemer**: lever stort set uafhængigt af bestilling — det ville være et separat modul, der taler med tavlen ved behov. Ingen konflikt med det byggede.

## Hvad ville have været "for sent"?

Godt at kende forskellen: Hvis vi havde bygget kulisse-versionen (kiosk sender direkte til én skærm, ingen central tavle), så var HVER af disse ønsker en ombygning. Det er præcis den fælde, den "hurtigere MVP" ville have lokket os i — se `HVORFOR-IKKE-EN-HURTIGERE-MVP.md`. Ting, der reelt ER dyre at ændre senere, er valg som "priser beregnes centralt" og "hver restaurant er adskilt" — og de blev truffet rigtigt fra start.

## Hvad jeg har gjort med dine ønsker nu

1. Skrevet dem ind i byggeplanens backlog (printer-støtte som muligt Etape 6-punkt, med de tre delkomponenter ovenfor)
2. Tilføjet dem til min permanente projekthukommelse, så de også overlever et modelskifte til Opus
3. **Ingen kode ændres nu** — v1-målet (demo til Loomis Pay) er uændret, og intet af dette blokerer det

**Én ting bør du dog undersøge i virkeligheden:** Spørg Burger Klubben, om de vil have skærm, printer eller begge i piloten. Hvis svaret er "printer er et krav", rykker vi printer-modulet frem før piloten (ikke før demoen). Det er en forretningsbeslutning, kun du kan træffe.

# 🎉 DEMO-KLAR — sådan kører du demoen
*Skrevet 7. juli 2026, da demo-milepælen blev nået*

Du kan nu vise hele flowet: en kunde bestiller på kiosken → ordren dukker **live** op på køkkenskærmen → køkkenet trykker den gennem Nye → I gang → Klar.

## Forberedelse (én gang, før demoen)

1. **Åbn Docker Desktop** (hvalen i menulinjen skal være i ro — "Docker Desktop is running")
2. **Gå ind i projektmappen FØRST** (dette er vigtigt — ellers virker ingen af kommandoerne). Åbn Terminal og skriv:
   ```
   cd "/Users/bamsefar/Desktop/kiosk skærm"
   ```
   Anførselstegnene skal med (mappenavnet har mellemrum + "æ"). Tjek: der skal nu stå `kiosk skærm %` til sidst i terminalen — **ikke** `~ %`. Står der `~`, er du i den forkerte mappe; kør `cd`-linjen igen.
3. Skriv derefter: `npx supabase start` — vent på at den er færdig (springer selv over, hvis den allerede kører). *Fejl om "port is already allocated" eller et projekt kaldet "bamsefar" betyder næsten altid, at du glemte trin 2 og står i den forkerte mappe.*
4. Skriv: `npm run seed:devices` — opretter de to skærme (kiosk + køkken) som færdig-parrede for Demo Burger. *(Kør også `npm run seed:admin` én gang, hvis du vil logge ind i admin — se nedenfor.)*
5. Skriv derefter: `npm run dev` — vent på "Ready". Lad vinduet stå åbent.

*(I en Claude Code-session kan du i stedet bare skrive: "gør demoen klar" — så ordner den alle trinene.)*

> **Om skærm-parring:** Hver kiosk og køkkenskærm er nu en "parret enhed" med sin egen nøgle. På din egen Mac i udviklings-tilstand parres Demo Burgers skærme automatisk, så linkene nedenfor bare virker. På rigtige tablets/i drift skal hver skærm parres én gang med en 6-cifret kode fra admin under **Enheder** (se afsnittet om admin).

## Demoen — to browservinduer på din Mac

| Vindue | Adresse | Rolle |
|---|---|---|
| 1 | `http://localhost:3000/kiosk/demo-burger` | **Kiosken** (kunden) |
| 2 | `http://localhost:3000/kds/demo-burger` | **Køkkenskærmen** |

**Vigtigt om lyd:** Klik/tryk én gang på køkkenskærm-vinduet, før demoen starter — browsere kræver ét tryk, før de må afspille lyd (skærmen viser selv en lille påmindelse, indtil det er gjort).

**Kør showet:**
1. Kiosk-vinduet: Tryk for at bestille → vælg *Spis her* eller *Tag med* → vælg en burger → fjern løget, tilføj ekstra ost → læg i kurv → til betaling → **Betal**
2. Stort ordrenummer vises → og *pling!* — ordren står allerede i **Nye** på køkkenskærmen
3. Køkkenvinduet: tryk på ordren → **I gang** → tryk igen → **Klar** → tryk igen → væk (afhentet)
4. Kiosken nulstiller sig selv efter kort tid — klar til "næste kunde"

## På to rigtige tablets (mere imponerende)

1. Begge tablets på **samme Wi-Fi** som din Mac
2. Da du kørte `npm run dev`, viste den en "Network"-adresse, fx `http://192.168.0.152:3000` — brug **den** i stedet for `localhost`:
   - Tablet 1 (kunde-siden): `http://192.168.0.152:3000/kiosk/demo-burger`
   - Tablet 2 (køkkenet): `http://192.168.0.152:3000/kds/demo-burger`
3. Mac'en skal være tændt og på samme netværk under hele demoen (den er "serveren")

## Hvis noget driller

- **Siden loader ikke:** Kør `npm run dev` igen i Terminal (i projektmappen)
- **"Fejl ved indlæsning" / tom menu:** Databasen sover — åbn Docker Desktop, vent, kør `npx supabase start`
- **Docker hænger (hvalen "arbejder" i evighed):** Genstart Docker Desktop (højreklik på hvalen → Quit, åbn igen). Kendte nykker på denne Mac — sker det tit, hjælper en genstart af hele Mac'en
- **Ordrer dukker ikke op live:** Genopfrisk køkkenskærm-vinduet én gang

## Hvad demoen IKKE har endnu (ærlighed over for publikum)
- **Betaling er en attrap** — knappen opretter ordren uden at trække penge (pointen i Loomis Pay-samtalen: dét hul udfylder de)
- **Admin-panelet** (menu-redigering, udsolgt-knap) bygges nu — Etape 4
- Engelsk sprog og billeder på varerne kommer i Etape 5

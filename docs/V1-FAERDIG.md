# 🎉 v1 er færdig — hele systemet er bygget og godkendt

*Skrevet 9. juli 2026, da hele version 1 blev færdigbygget og bestod den afsluttende gennemgang.*

Det her er den korte, ærlige opsamling: hvad du har fået bygget, hvordan du kører det, og hvad de næste skridt er. Ingen teknisk baggrund nødvendig.

---

## Hvad du har nu

Et komplet **selvbetjenings-kiosksystem** til en restaurant — samme grundidé som McDonald's skærme — med tre dele der spiller sammen:

**1. Kiosken (kunden bestiller selv)**
- Startskærm → *Spis her* eller *Tag med*
- Menu med billeder-plads, kategorier og priser
- Byg din ret: fjern ingredienser, tilføj ekstra, vælg tilvalg
- Kurv → betaling → stort ordrenummer
- Nulstiller sig selv til næste kunde efter kort tid
- **Kan skifte mellem dansk og engelsk** med et tryk

**2. Køkkenskærmen (personalet)**
- Ordrer dukker op **live** i samme sekund kunden betaler (med lyd)
- Tryk en ordre gennem *Nye → I gang → Klar → afhentet*
- Viser tydeligt hvis netforbindelsen ryger

**3. Admin (ejeren styrer alt fra én login)**
- **Menu:** opret/redigér retter, priser, kategorier, tilvalg
- **Udsolgt-knap:** skjul en ret fra kiosken med ét tryk
- **Ordrer:** se dagens bestillinger med tid, beløb og detaljer
- **Indstillinger:** skift restaurantnavn og velkomsttekst på kiosken
- **Enheder:** par nye skærme med en 6-cifret kode, og spær dem der ikke skal have adgang mere

## Det du ikke ser, men som er det vigtigste

- **Priser kan ikke snydes.** Beregnes altid på serveren — skærmen sender kun "hvilke varer", aldrig beløb.
- **Dobbelt-tryk giver aldrig to ordrer**, og et automatisk genforsøg ved netfejl laver heller aldrig en ekstra.
- **Hver restaurants data er adskilt.** Én restaurant kan aldrig se eller røre en andens.
- **Skærmene er låst til deres egen restaurant** med en digital nøgle. En tilfældig på nettet kan hverken oprette eller læse ordrer.
- **Gamle kvitteringer bevares korrekt**, selv når du ændrer menuen bagefter.

Alt dette er ikke bare påstået — det er bevist med **327 kode-tests, 112 database-tests og 5 fuld-browser-tests**, plus en afsluttende sikkerheds-gennemgang hvor 5 forskellige indbrudsforsøg alle blev afvist.

---

## Sådan kører du det (demo)

Se den detaljerede opskrift i **`DEMO-KLAR.md`**. Kort fortalt:

1. Åbn **Docker Desktop** (vent til hvalen er i ro)
2. Terminal i projektmappen: `npx supabase start`
3. `npm run seed:devices` (parrer demo-skærmene) — og `npm run seed:admin` hvis du vil logge ind i admin
4. `npm run dev` → åbn `http://localhost:3000/kiosk/demo-burger` og `.../kds/demo-burger`

**Admin-login (kun lokalt):** `ejer@demoburger.dk` / `demo1234`

### Lille demo-finpudsning (valgfrit)
Hvis du har testet meget i dag, kan demoens ordrenumre starte højt (fx #18) i stedet for #1. Numrene **nulstilles automatisk hver ny dag**, så kører du demoen en anden dag, starter den ved #1 helt af sig selv.

Vil du nulstille dem *med det samme* i dag, kan du skrive denne kommando i chatten (med `!` foran, så den kører hos dig):

```
! docker exec supabase_db_kiosk_sk_rm psql -U postgres -c "DELETE FROM orders WHERE restaurant_id=(SELECT id FROM restaurants WHERE slug='demo-burger'); DELETE FROM order_daily_counters WHERE restaurant_id=(SELECT id FROM restaurants WHERE slug='demo-burger'); DELETE FROM restaurants WHERE slug='rereview-mrdgotty';"
```

(Jeg måtte ikke selv køre den — sikkerhedssystemet blokerer alt der ligner masse-sletning, hvilket er en god ting. Derfor får du den til selv at køre.)

---

## Hvad er IKKE med i v1 (og hvorfor)

Det her er bevidste, planlagte fravalg — ikke mangler:

| Ikke med endnu | Hvorfor / hvad kræver det |
|---|---|
| **Rigtig betaling** | v1 har en "attrap"-betalingsknap. Rigtig kortbetaling er præcis det, **Loomis Pay-mødet** handler om — deres terminaler kobles på vores software. Systemet er bygget klar til det. |
| **Bonprinter / kvitteringer på papir** | Står på backloggen. Se `PRINTERE-POS-OG-INTEGRATIONER.md`. |
| **Billeder uploadet direkte i admin** | Menuen har plads til billeder, men selve upload-funktionen er skudt til efter v1 (kræver ekstra lagring). |
| **Udrulning til rigtige tablets / online** | Kører lokalt nu. Næste skridt er at lægge det på en server (deploy) og låse tablets i kiosk-tilstand. |

---

## Næste skridt (i den rækkefølge jeg anbefaler)

1. **Kør demoen** for dig selv og bliv fortrolig med flowet (`DEMO-KLAR.md`).
2. **Loomis Pay-mødet:** vis demoen, tal om at koble deres betaling på. Det er den største manglende brik til rigtig drift.
3. **Burger Klubben-pilot:** når betaling er på plads, kør en rigtig pilot hos én restaurant. Det er dér man finder de sidste ting, ingen plan fanger.
4. **Udrulning:** lægge systemet online + tablet-opsætning. Kan planlægges parallelt med betalings-integrationen.

## Småting der venter (alle harmløse for demo/pilot)

Den afsluttende gennemgang fandt **nul blokerende fejl**. Der er en liste på 10 små forbedringspunkter til efter v1 (fx en ekstra sikkerhedsmarkering på en cookie, en "gemt!"-bekræftelse i indstillinger, rotering af skærm-nøgler). De er alle lav prioritet og står dokumenteret i `.superpowers/sdd/final-review.md`. Ingen af dem står i vejen for demoen eller piloten.

---

## Kort sagt

**Fundamentet er bygget efter professionel standard — ikke som en prototype.** Sikkerhed, priser og data-adskillelse er på plads fra dag 1. Til demo og pilot hos én restaurant er systemet robust nok nu. Til mange restauranter kræver det betalings-integration og drift-opsætning — men det er den rigtige rækkefølge, og du er klar til at tage det næste skridt med Loomis.

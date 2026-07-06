# Strategi & Forretning — alle svar fra vores diskussion

*Klik dig rundt her i stedet for at lede i chatten. Søsterfilen `SÅDAN-VIRKER-DET.md` forklarer hvordan systemet virker teknisk.*

---

## Hvad kan gå galt — ærlige risici

- **Internettet ryger midt i en bestilling:** kiosken viser en venlig "forbindelsen er væk, prøver igen"-skærm og gemmer kundens kurv i tablettens hukommelse. Når wifi vender tilbage, fortsætter den. Dobbelttryk-beskyttelsen betyder, at en ustabil forbindelse aldrig kan oprette samme ordre to gange. Værste fald: kunden bestiller ved disken.
- **Tabletten crasher i frokostrushet:** kiosk-appen genstarter selv ind i kiosktilstand. Intet går tabt — ordrer ligger i skyen, ikke på tabletten. Reglen til enhver restaurant: kiosken *tilføjer* kapacitet, disken er altid fallback.
- **Nedetid hos cloud-leverandøren:** hvis Supabase eller Vercel går ned, rammes alle restauranter på én gang — bagsiden af at alle deler ét system. Disse leverandører kører med ca. 99,9%+ oppetid (minutter om måneden), og derfor vælger vi store, kedelige leverandører. Vi sætter overvågning op, så *du* får besked, før restauranterne ringer.
- **Køkkenet overser en ordre:** lydalarm ved nye ordrer; ordrer der ligger urørt for længe bliver visuelt larmende på køkkenskærmen. Senere: bonprinter som backup.
- **Databrud:** adskillelsen mellem restauranter håndhæves af selve databasen, vi rører aldrig kortnumre (det gør betalingsterminalen), og kiosk-ordrer indeholder næsten ingen persondata — hvilket også gør GDPR let.
- **Den største risiko er ikke teknisk:** at bygge for meget, før rigtige restauranter har givet feedback. Derfor er første mål en demo-klar kiosk, ikke en færdig platform.

---

## Din rolle mens jeg bygger

1. **Opret tre gratis konti** (jeg guider dig igennem hver): GitHub (hvor koden bor), Supabase (databasen), Vercel (hosting). ~20 minutter, almindelige browser-tilmeldinger.
2. **Vær smagsdommer:** efter hver fase får du et link — klik igennem som en kunde, prøv at ødelægge det. Hvis noget forvirrer dig, forvirrer det en kunde. Dit ikke-tekniske blik er en styrke, ikke en svaghed.
3. **Træf forretningsbeslutningerne:** produktnavn, demo-menuens indhold (helst Burger Klubbens rigtige menu — tag billeder af den), prissætning.
4. **Sideløbende:** book Loomis Pay-mødet, snak med 3–5 restaurantejere om hvad der irriterer dem.

---

## Go-to-market-strategi

- **Snæver målgruppe først:** burger/kebab/pizza/shawarma-uafhængige i én by. Samme menustruktur, samme smerte, og rygtet spredes mellem ejere.
- **Demoen ER pitchen:** gå ind med en tablet, giv den til ejeren, lad dem bestille på 2 minutter. Ingen slides.
- **Dræber-statistikken:** kiosker løfter gennemsnitsordren 20–30% (de glemmer aldrig at spørge "vil du have bacon på?", og kunder bestiller mere uden kø bag sig). Én pilotrestaurant, der beviser det tal, slår al markedsføring.
- **Burger Klubben = gratis/billig pilot** mod at være showcase og dele deres tal.
- **Loomis Pay som distributionspartner, ikke kun leverandør:** de sælger allerede betalingsterminaler til præcis dine målkunder. Hvis de bundler din kiosk med deres terminal, sælger de for dig.
- **Prissætning:** fast månedspris per lokation, **ingen omsætningsandel** — ejere hader omsætningsandele (det er takeaway-platformenes model), så fast pris er i sig selv et salgsargument.

---

## Konkurrenter i Danmark (verificér med frisk research før Loomis-mødet)

- **Flipdish** — international, kiosker + onlinebestilling, eget hardware, enterprise-agtig pris.
- **QuickOrder / OnlinePOS** — danske POS-firmaer; kiosken er et tilkøb til deres betalte kassesystem.
- **OrderYOYO** — dansk, online takeaway-bestilling med omsætningsandel, ikke rigtig kiosker.
- **Ordr / Favrit** — nordisk QR-kode-bordbestilling (telefonbaseret, ikke kioskskærme).

Deres fælles svagheder, du udnytter: de kræver køb af *deres* POS eller hardware, lange kontrakter, kiosken er et vedhæng. Dig: virker på enhver tablet, kiosk-først, fast pris, dansk stifter der møder op personligt.

---

## AI-idéer — hvor det faktisk giver en fordel

To med reel, umiddelbar salgseffekt:

1. **AI-menuimport** ⭐ — restauranten fotograferer deres papirmenu; AI bygger hele den digitale menu (kategorier, retter, priser, ingredienser, dansk + engelsk) på minutter. Onboarding falder fra timer til minutter, og det er et wow-øjeblik i demoen: *"Tag et billede af jeres menukort… og det er en kiosk."*
2. **Smart mersalg** ⭐ — kiosken foreslår "tilføj pomfritter + drik for 25 kr?" ud fra kurven. Start med simple regler ejeren sætter, senere lærer den af ordrehistorik. Driver direkte de 20–30% større ordrer — featuren der betaler restaurantens abonnement alene.

Senere: automatisk menuoversættelse (da → en → de/ar til turister), en ugentlig AI-rapport i almindeligt sprog til ejeren ("din bestseller faldt 15% om tirsdagen; bacon er dit bedst tjenende tilvalg"), AI-assisteret allergenmærkning (kun vejledende — ejeren bekræfter). Modstå AI for AI'ens skyld alle andre steder.

---

## Navn, brand og domæne

**Vigtigste indsigt:** dit brand er et **B2B-brand**. Kunderne i restauranten ser *restaurantens* navn og logo på kioskskærmen — ikke dit. Dit navn skal virke over for restaurantejere og partnere: troværdigt, nemt at sige i telefonen, nemt at google.

**Krav til et godt navn:**
- Kort, let at udtale på dansk OG engelsk (holder ved nordisk ekspansion)
- `.dk`-domænet ledigt (tjek dk-hostmaster.dk) — og gerne `.com`
- Undgå ordet "kiosk" alene — på dansk betyder det også en bladkiosk

**Idéer** (tjek selv tilgængelighed): **Bestillo**, **Bestilly**, **TapMenu**, **Menulo**, **Ordino**, **Kvikk**.

**Praktisk tjekliste:** 1) find 3-5 kandidater → 2) tjek .dk + .com-domæne → 3) tjek CVR-registret (virk.dk) og varemærker (dkpto.dk) → 4) registrér virksomhed på virk.dk. Enkeltmandsvirksomhed er gratis og nok til pilotfasen; ApS beskytter din privatøkonomi og ser mere seriøst ud, men kræver indskudskapital.

---

## Prissætning i detaljer

**Dine omkostninger** (det vigtige: de er næsten flade):
- Infrastruktur (Supabase + Vercel betalte planer): ca. **350 kr/md i alt** — ikke per restaurant. Dækker komfortabelt de første mange restauranter.
- Marginal omkostning per ekstra restaurant: få kroner om måneden.
- AI-features (menuimport): få kroner per import.
- Din reelle omkostning er **din tid**: onboarding, support, salg.

**Foreslået prismodel:**
- **599 kr/md per lokation** — inkl. 1 kiosk + køkkenskærm + admin
- **+150 kr/md per ekstra kiosk**
- **Oprettelse: 0–2.500 kr** (frafaldes for piloter — "gratis opsætning" sælger)
- **Hardware: restauranten køber selv** (du anbefaler modeller) — ingen penge bundet i lager
- **Ingen omsætningsandel. Punktum.**

**Regnestykket** (ved 599 kr/md):

| Restauranter | Din omsætning/md | Dine infra-udgifter/md |
|---|---|---|
| 10 | ~6.000 kr | ~350 kr |
| 50 | ~30.000 kr | ~1.000 kr |
| 100 | ~60.000 kr | ~2.000 kr |

Ved 50 restauranter er det en levevej. Det afgørende nøgletal er ikke salg men **churn** (opsigelser) — derfor betaler god onboarding og support sig direkte.

**Værdi-ankeret når du sælger:** en restaurant med 30.000 kr i ugeomsætning, der får 20% større gennemsnitsordrer, tjener **tusindvis af kroner ekstra om måneden** — mod en pris på 599 kr. Sælg aldrig på prisen — sælg på det regnestykke.

---

## Vejen til Loomis Pay-mødet

**Tidslinje (cirka, fra byggestart):**
- **Uge 1–2:** fundament + hele kiosk-flowet med mock-betaling → du har en demo i hånden
- **Uge 3:** køkkenskærmen + polering; "Demo Burger" med flotte billeder og realistisk menu
- **Uge 4:** let admin-dashboard + generalprøve → **book mødet her**

**Klar før mødet:**
- To tablets: én som kiosk, én som køkkenskærm (øjeblikket hvor ordren popper op ER demoen)
- En backup-video af demoen på din telefon (hvis deres wifi driller)
- En one-pager (én side: hvad, for hvem, hvor de passer ind) — den laver jeg til dig
- Et 3-minutters manuskript: 2 min kundeflow → tryk "Betal" → *"og lige her er hullet, der har form som jeres terminal"* → ordren rammer køkkenskærmen

**Hvad du beder dem om:**
1. Adgang til deres integrations-dokumentation og en **testterminal**
2. En teknisk kontaktperson
3. Én fælles pilot (Burger Klubben) hvor deres terminal + din kiosk kører sammen
4. Til sidst distributionsspørgsmålet: *"I sælger terminaler til præcis mine kunder — kunne I se jer selv tilbyde kiosken sammen med terminalen?"*

Du beder dem ikke om penge. Du tilbyder dem en grund til, at restauranter vælger *deres* terminal.

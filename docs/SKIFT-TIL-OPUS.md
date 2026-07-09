# Skift til Opus — kan det betale sig, og præcis hvordan?
*Skrevet 8. juli 2026*

## Kan det betale sig, når Opus skal "læse ind" først?

**Ja, klart.** Regnestykket:

- **Opus' indlæsning er en engangsudgift på ca. 2-3 minutters læsning** (HANDOVER.md + fremdriftsfilen + én arbejdsbeskrivelse — resten læser den først, når den skal bruges). Det er småpenge.
- **At fortsætte med Fable er en løbende udgift.** Hver eneste besked i denne samtale — hver hjælper-rapport, hver anmelderdom, hver beslutning — betales til Fable-pris, og der er 4 opgaver + slutgennemgang tilbage. Den løbende udgift er mange gange større end Opus' engangs-indlæsning.
- **Bonus:** Denne samtale er efterhånden meget lang, og lange samtaler er i sig selv dyrere pr. besked. En frisk Opus-session starter faktisk *lettere* end at fortsætte her.

Kort sagt: Indlæsningen koster én kop kaffe; at blive i Fable koster abonnementets ugebudget.

## Hvad med at skifte TILBAGE til Fable senere?

Det er nemt, for det er **præcis samme mekanisme** — filerne bærer al viden, ikke modellen:

- Når Opus har meldt Opgave 13 færdig, starter du bare endnu en ny session, vælger **Fable** med `/model`, og skriver: *"Læs `.superpowers/sdd/HANDOVER.md` og kør slutgennemgangen (se task-13-brief.md, afsnittet 'After this task')"*.
- Fable skal også læse ind — men slutgennemgangen kræver alligevel, at den læser hele projektet, så der er intet spildt.
- Og hvis Fable er lukket for dit abonnement til den tid? Så kører Opus slutgennemgangen. Den bliver god — bare en anelse mindre skarp.

**Tommelfingerregel:** Skift af model er billigt, når alt står i filer (vores situation). Det er kun dyrt, hvis viden bor i samtalen (det har vi bevidst undgået hele vejen).

## PRÆCIS sådan gør du (trin for trin)

**Vigtigt først:** Intet kører lige nu — Opgave 9 er lukket, og ingen hjælpere arbejder. Det er derfor, det er et godt skiftetidspunkt.

1. **Denne session skal ikke "afsluttes" på nogen særlig måde.** Den koster intet, når den er stille. Du kan bare lade den ligge eller lukke vinduet/fanen.
2. **Åbn en NY session i den SAMME mappe** (ikke en ny mappe! Projektet bor i `Desktop/kiosk skærm`, og det skal den nye session også):
   - **I appen/browseren:** Vælg projektet "kiosk skærm" → klik "Ny session" (eller +)
   - **I Terminal:** Åbn Terminal → skriv `cd ~/Desktop/"kiosk skærm"` → skriv `claude`
3. **Vælg model:** Skriv `/model` og vælg **Opus** i listen
4. **Skriv (kopiér gerne):**
   > Læs `.superpowers/sdd/HANDOVER.md` og fortsæt byggeriet fra ⭐ START HERE.
5. Det var det. Opus læser ind, sender en hjælper på Opgave 10 og melder tilbage på dansk som hidtil.

**Én regel:** Kør ikke to dirigenter samtidig — når Opus-sessionen er i gang, så giv ikke *denne* session flere "byg videre"-beskeder. (Spørgsmål kan du altid stille begge steder.)

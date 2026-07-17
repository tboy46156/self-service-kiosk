# Loomis Pay — status på test-opsætning (2026-07-17)

## Hvad der er sket
Efter mødet har I fået svar fra en anden Loomis Pay-medarbejder (hardware/integrations-team, cc'et Tina Johnson for DK-delen). Kort opsummeret:

1. **Fysisk betalingsterminal (P2 Pinpad)** er allerede sendt til jer med GLS, og den er sat op i deres test-miljø — I kan altså tage imod test-betalinger med den nu.
2. **Adgangsnøgler til testen:**
   - API nøgle: `test`
   - Port: `456789`
3. De spørger, om I har modtaget **dokumentation for deres POS-API** (det er de to links fra det oprindelige møde: docs.teller.loomispay.com + api.kasseservice.no/docs).
4. De kan sætte en **test-merchant** op for POS-integrationen. Vigtig detalje: teknisk set foregår det via deres **produktionsplatform** — det bliver ikke et separat "legetøjs"-miljø, men en helt almindelig merchant-oprettelse, som bare er mærket som jeres test.
5. **De mangler fra jer:** et firmanavn og et CVR-nummer, som den nye test-merchant skal oprettes under.

## Ting værd at bemærke
- **Port-nummeret ser mistænkeligt ud.** Rigtige netværks-"porte" går kun op til 65535 — `456789` er for højt til at være en normal port. Det er sandsynligvis en fejlskrivning, eller også dækker "Port" her over noget andet (fx et terminal-ID eller merchant-ID) i deres eget system. Værd at spørge ind til, så I ikke sidder fast senere på grund af en tastefejl.
- **Bekræft simpelt:** ja, I har allerede modtaget de to dokumentationslinks fra det første møde — det kan bare bekræftes kort i jeres svar.

## Beslutning (2026-07-17)
Valgt: spørg Loomis Pay om et dummy/placeholder-navn er okay til ren teknisk sandbox-test, i stedet for at binde test-merchanten til et rigtigt CVR (hverken eget selskab eller Burger Klubben) på nuværende tidspunkt.

## Udkast til svar (sendt)
Dækkede: (1) bekræftede modtagelse af de to dokumentationslinks, (2) spurgte ind til det mistænkelige portnummer, (3) spurgte om et placeholder-firmanavn/CVR er okay til test-merchanten.

## Svar modtaget fra Nicole Barbosa-Winther (2026-07-17)
> "Ja. porten kan være hvilken som helst tal du fortrækker - vi kan sagtens bruge 65535."
>
> "I forhold til test merchant - vi kan oprettet en merchant der hedder Yusuf Test Merchant som du kan bruge med CVR 0000000 så der ikke er nogen juridisk enhed forbundet."

**Test-merchant: afklaret.** Navn: "Yusuf Test Merchant", CVR: 0000000 — ingen juridisk enhed bundet til testen. Klar til brug.

**Port-svaret: værd at bemærke, ikke en blocker.** At de siger "porten kan være et hvilket som helst tal du foretrækker" er lidt usædvanligt — et rigtigt netværksportnummer er normalt ikke noget man "foretrækker" frit, det er en teknisk begrænsning (0–65535). Det tyder på, at "Port" i deres system nok ikke er en klassisk netværksport, men et internt felt de bruger til noget andet (fx en identifikator). Praktisk løsning: brug **65535**, som de selv foreslog — det er under alle omstændigheder et gyldigt tal, så der er ingen risiko ved at bruge det.

**Opdaterede test-oplysninger:**
- Test-merchant navn: `Yusuf Test Merchant`
- CVR: `0000000`
- API nøgle: `test`
- Port: `65535`

**Sikkerhedsnote:** Disse er alle tydelige placeholder-/sandbox-værdier, så der er ikke reel risiko ved at have dem stående her. Men **når I når til den rigtige tekniske integration** (skriver kode der bruger disse nøgler), bør de rigtige nøgler flyttes til en `.env`-fil (som ikke committes til git) frem for at stå i en almindelig dokumentationsfil — vane værd at etablere nu, inden der kommer rigtige/følsomme nøgler ind i billedet.

## Status
Test-opsætning er nu klar: fysisk terminal modtaget og sat op, POS test-merchant oprettet, adgangsoplysninger på plads. Næste skridt er den egentlige tekniske integration (kode mod `PaymentProvider`-interfacet) — ikke noget der haster, men kan planlægges når I er klar.

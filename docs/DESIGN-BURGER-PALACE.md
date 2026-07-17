# Design: Burger Palace (kiosk + KDS redesign)

Dato: 13. juli 2026. Besluttet sammen med Claude efter gennemgang af 5 referencebilleder.

## Hvad det handler om

En ren visuel opgradering af kiosk-skærmen og køkkenskærmen (KDS).
**Ingen logik, flows, database eller admin-sider ændres — kun udseende.**

## Beslutninger

| Beslutning | Valg |
|---|---|
| Stil | Fed, moderne "streetwear"-stil: store kondenserede VERSAL-overskrifter, mørkt foto-hero øverst, cremefarvede kort |
| Farver | Mørk koksgrå baggrund + varm amber/orange som accentfarve. Rød bruges KUN til "udsolgt" og fejl |
| Navn | Skærmene siger "Burger Palace". Webadressen forbliver `/kiosk/demo-burger` (ellers skal ~20 testfiler ændres) |
| Flow | Attract-skærm → "Spis her / Tag med"-valg → menu → vare → kurv → betaling → bekræftelse (uændret rækkefølge) |
| Billeder | Ingen fotos endnu. Pæne illustrerede pladsholdere pr. kategori (burger-ikon på varm gradient). Rigtige fotos kan tilføjes senere i admin |
| Tema | Kiosk og KDS er låst til ét fast udseende — de skifter IKKE med enhedens lys/mørk-indstilling. Admin følger stadig systemet |
| KDS | Beholder kolonnerne (ny / i gang / klar), men kortene restyles: farvet header der skifter grå → orange → rød når ordren bliver gammel (~10 min), stort ordrenummer og tid, store knapper |

## Bundbjælken og kurven (vigtigste UX-beslutning)

På alle bestillingsskærme sidder en bjælke fast i bunden, der aldrig scroller væk:

- **Venstre (creme):** "Kurv" med antal varer og totalpris — tryk for at se kurven
- **Højre (amber, stor):** knappen der fører videre mod betaling
- Bjælken vises først, når der er noget i kurven

**Kurven er IKKE en ny side** — den glider op som et panel (bottom sheet) hen over menuen, ligesom i referencebilledet: varelinjer med lille billede, +/−-knapper og pris, total nederst, og én stor amber "Gå til betaling"-knap i fuld bredde. Tryk uden for panelet lukker det, og man står stadig i menuen.

Hvorfor bunden: kiosk-skærme er høje og monteret i brysthøjde — hænderne hviler naturligt nederst. Reglen kunden lærer: **den store knap i bunden fører dig altid videre.**

## Skærme

1. **Attract-skærm** — mørk, stort madbillede-område, "BURGER PALACE"-logotekst, én stor "Tryk for at bestille"-knap, sprogskifter
2. **Spis her / Tag med** — to kæmpe kort side om side med ikoner
3. **Menu** — kategoriliste i venstre side med ikoner, varekort med pladsholder-billede, navn og pris, bundbjælke med kurv + videre
4. **Varedetalje** — stort billede, ingredienser som tryk-chips, antal +/−, fast "Tilføj til kurv"-bjælke i bunden
5. **Kurv** — bottom sheet-panel over menuen (ikke en ny side): varelinjer med +/−, total, stor "Gå til betaling"-knap
6. **Betaling** — stor total, tydelig betal-knap
7. **Bekræftelse** — kæmpe ordrenummer, "Tak!", nedtælling til nulstilling
8. **KDS** — mørk topbjælke med restaurantnavn og antal åbne/færdige, kort i kolonner med alders-farver

## Udskudt til senere (bevidst fravalgt nu)

- **Drikkevare-mersalg** ("Vil du have noget at drikke?" før betaling) — god omsætningsidé, men ny funktionalitet. Tages som egen opgave bagefter
- Rigtige madfotos i seed-data
- Fuld omdøbning af webadressen til `/kiosk/burger-palace`

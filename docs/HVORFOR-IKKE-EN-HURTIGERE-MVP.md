# "Skulle vi ikke bare have lavet en MVP først?"
*Skrevet 6. juli 2026 — svar på Yusufs spørgsmål under byggeriet*

## Det korte svar
Det **er** en MVP, vi bygger. Målet for v1 blev fastlagt sammen med dig: en **demo-MVP** — noget du kan vise Loomis Pay og Burger Klubben på to tablets. Etape 1-3 leverer præcis dét og ikke mere.

## Hvad vi allerede HAR skåret fra (det er dét, der gør det til en MVP)
- **Rigtig betaling** → attrap-knap (integrationen er netop Loomis Pay-samtalen)
- **Admin-panel** → kommer EFTER demoen er klar (Etape 4)
- **Engelsk sprog, billeder, fejl-polering** → Etape 5, til sidst
- **Enheds-parring, rigtige kiosk-tablets** → senere
- **Kun ÉN testrestaurant** med en håndbygget menu

## Den endnu hurtigere version, vi fravalgte — og hvorfor
Man kunne lave en "kulisse-demo" på ca. 1 time: en flot skærm med en hardkodet menu, ingen rigtig database, ordren "sendes" bare til en anden browserfane. Den ville se identisk ud i en 5-minutters demo.

Vi fravalgte den af tre grunde:

1. **Burger Klubben-piloten.** En kulisse kan demonstreres, men ikke *bruges*. Dit mål er en pilot i en rigtig restaurant kort efter demoen — kulissen skulle så smides væk, og alt bygges forfra. Samlet tid: længere, ikke kortere.
2. **Publikummet er et betalingsfirma.** Loomis Pay lever af transaktionssikkerhed. At prisen beregnes på serveren, at dobbelt-tryk ikke giver to ordrer, at restauranter ikke kan se hinandens data — det er deres sprog. "Det er bygget rigtigt under motorhjelmen" er et salgsargument i det møde, ikke spildtid.
3. **Fundament kan ikke eftermonteres.** Sikkerhed og korrekte priser er som et fundament under et hus — bygger man huset først, kan man ikke skubbe fundamentet ind bagefter uden at rive ned. Alt det "usynlige" arbejde i Etape 1-2 er netop de ting, der er 10× dyrere at tilføje senere.

## Hvor meget "ekstra" har den rigtige tilgang kostet?
Realistisk: **1-2 dages byggetid mere** end kulissen — og det meste af forsinkelsen indtil nu har faktisk været din Macs fulde disk og Docker-problemer, ikke grundigheden. Til gengæld fangede kvalitetssikringen allerede en pris-snyde-fejl og et ordrenummer-problem, som ellers var dukket op *midt i piloten*.

## Tommelfingerregel fremover
- **Kulisse-MVP**: rigtig, når man kun skal teste "gider nogen overhovedet have det her?"
- **Walking skeleton-MVP** (vores): rigtig, når man ved, produktet skal bruges af rigtige kunder kort efter — tynd skive af alt, men bygget på rigtigt fundament.

Du har allerede valideret interessen (Burger Klubben vil pilotere, Loomis-mødet er målet) — derfor er vores valg det rigtige til din situation.

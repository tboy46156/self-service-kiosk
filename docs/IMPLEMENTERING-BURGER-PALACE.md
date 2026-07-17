# Implementeringsbrief: Burger Palace redesign

Teknisk opskrift til en agent (eller udvikler), der skal bygge designet i
`docs/DESIGN-BURGER-PALACE.md`. Læs BEGGE dokumenter før du går i gang.

> Status 13. juli 2026: En agent er allerede sat i gang med denne opgave.
> Dokumentet gemmes, så arbejdet kan genoptages eller gentages senere.

## Før du skriver kode

1. Læs `AGENTS.md` i roden — denne Next.js-version har breaking changes.
   Læs de relevante guides i `node_modules/next/dist/docs/` først.
2. Læs `docs/DESIGN-BURGER-PALACE.md` — designbeslutningerne. Følg dem præcist.

## Omfang

Visuelt redesign af kiosk-flowet (`src/app/kiosk/**`) og KDS
(`src/app/kds/**`) + ÉN flow-ændring: kurven bliver et bottom sheet-overlay.
Rør IKKE admin-sider, databaseskema, RPC'er eller forretningslogik.

## Teknik

- Tailwind CSS v4 (`@import "tailwindcss"` + `@theme inline` i
  `src/app/globals.css`). Definér brandfarverne som theme-tokens dér.
- Skrifttyper via `next/font/google` (fx Anton/Archivo Black til overskrifter).
  INGEN eksterne netværks-assets (ingen remote billeder — kiosken kan være offline).
- Restaurantnavnet kommer fra databasen: ret `supabase/seed.sql` fra
  'Demo Burger' til 'Burger Palace', men BEHOLD slug `demo-burger`
  (mange tests afhænger af den). Opdatér tests der asserter det gamle navn.
- Lås temaet: fjern `dark:`-varianter og prefers-color-scheme i kiosk og KDS.
  Admin beholder nuværende opførsel.
- Touch-first: tap-mål min. ~48 px, `active:`-feedback på tryk.
- Alle nye tekster gennem i18n (`src/lib/kiosk-messages.ts`, `pickLocalized`)
  på både dansk og engelsk. KDS forbliver kun dansk.
- Bevar alle `data-testid` og tilgængeligheds-roller/-labels som tests bruger —
  tjek `tests/unit/*.tsx` FØR du ændrer markup.

## Skærm for skærm

1. **Start** (`page.tsx` + `start-cta.tsx`): mørk, stor "BURGER PALACE"
   display-typografi, hero-område (varm gradient + burger-mærke, ingen fotos),
   én kæmpe amber "Tryk for at bestille"-knap, sprogskifter bevares.
2. **vaelg/** (`order-type-choice.tsx`): "Hvor vil du spise?" — to kæmpe kort
   side om side: "Spis her" / "Tag med" med ikoner.
3. **menu/** (`menu-browser.tsx`): kategoriliste til venstre med ikoner,
   creme varekort, illustreret pladsholder pr. kategori når `imageUrl` er null.
4. **item/[itemId]/** (`item-detail-view.tsx`): stor billed-header,
   ingredienser som chips, antal-stepper, fast "Tilføj til kurv"-bjælke i bunden.
5. **Kurv = bottom sheet-overlay** (flow-ændringen): panel der glider op over
   menuen. Varelinjer med lille billede, +/−, pris, total, fuldbredde amber
   "Gå til betaling". Tryk på scrim lukker. Genbrug basket-view-logikken.
   BEHOLD `/kurv`-ruten funktionel som side-fallback (tests + deep links),
   men bundbjælkens Kurv-knap åbner overlayet.
6. **Bundbjælke** på menu/vare-skærme når kurven ikke er tom: venstre creme
   segment "Kurv · antal · total" (åbner overlay), højre stor amber videre-knap.
7. **betaling/** (`checkout-view.tsx`): stor total, tydelig betal-knap.
   Ingen logikændringer.
8. **bekraeftelse/** (`confirmation-view.tsx`): kæmpe ordrenummer, "Tak!",
   behold auto-nulstilling.
9. **KDS** (`kds-board.tsx`): BEHOLD kolonner og al logik. Kun styling:
   mørk topbjælke, kort med farvet header efter alder
   (normal → orange ~5 min → rød ~10 min, brug den eksisterende tickende alder),
   stort ordrenummer/tid, store knapper.

## Verifikation før du er færdig

- `npx vitest run` skal være grøn — ret det du selv har ødelagt
  (inkl. navne-assertions efter seed-ændringen).
- Lint + `npx tsc --noEmit` skal være rene.
- Kør IKKE e2e-/db-tests (kræver lokal Supabase) — men ødelæg ikke deres selektorer.
- Commit ikke — efterlad ændringerne i arbejdstræet.

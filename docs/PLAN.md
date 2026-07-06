# Self-Service Kiosk Platform for Danish Restaurants — Design & Plan

## Context

Build a multi-tenant SaaS self-service ordering system (like McDonald's kiosks in Denmark) for small/medium restaurants. Many restaurants will share one platform, so the system must be **scalable, reliable, and very secure**. Payment integration is **deferred** but designed for. Greenfield project — the directory `/Users/bamsefar/Desktop/kiosk skærm/` is empty.

## Decisions made (with the user)

| Decision | Choice |
|---|---|
| Kiosk hardware | Any device — web app in fullscreen/kiosk browser mode |
| Menu management | Full restaurant-facing admin dashboard in v1 |
| Kitchen side | Web-based KDS (Kitchen Display Screen) in v1; receipt printers later |
| Stack | Next.js (TypeScript) + Supabase (Postgres, Auth, Realtime, RLS) — chosen over MongoDB because the data is relational, order creation needs transactions, RLS gives database-level tenant isolation, and Realtime powers the KDS |
| Order flow start | Dine-in / takeaway (*Spis her / Tag med*) choice first |
| Languages | Danish default + English toggle, translation-ready data model |
| Customization | Remove default ingredients + paid extras (+bacon 8 kr) + simple option groups (size, sauce) |
| Payment | Stubbed behind a `PaymentProvider` interface; order statuses include payment states |

## Architecture

**One Next.js app (App Router, TypeScript) with three surfaces**, deployed as a single unit; Supabase as the backend.

- `/kiosk` — fullscreen customer ordering UI (device-paired, no human login)
- `/kds` — kitchen display, realtime order board (device-paired)
- `/admin` — restaurant dashboard (email/password login per staff member)

Alternatives considered and rejected for v1: monorepo with separate apps per surface (unneeded deployment complexity now; code will be structured so surfaces can split later), and a custom backend API (would hand-build auth/realtime/tenant-isolation that Supabase provides audited).

## Kiosk customer flow

1. Start screen (restaurant branding) → tap to begin
2. **Spis her / Tag med** choice
3. Menu: category rail on the left (~20% width), item grid on the right (~80%)
4. Item detail: remove default ingredients, add paid extras, pick option groups → **Tilføj til kurv**
5. Basket: review, edit quantities, remove lines
6. Checkout: mock "Pay" step (stub) → order created
7. Confirmation: large order number → auto-reset to start screen after idle timeout (also resets from any screen when idle)

## Data model (Postgres, all prices in øre as integers)

- `restaurants` — id, name, slug, settings (jsonb), active
- `restaurant_members` — user_id → restaurant_id, role (owner/staff)
- `devices` — kiosk or KDS, restaurant_id, scoped credential, status, paired_at
- `categories` — restaurant_id, name `{da,en}` jsonb, sort_order, active
- `items` — restaurant_id, category_id, name/description `{da,en}`, price_øre, image, sort_order, active
- `ingredients` — restaurant_id, name `{da,en}`, extra_price_øre
- `item_ingredients` — item_id ↔ ingredient_id, default_included, removable, addable_as_extra
- `option_groups` + `options` — e.g. size/sauce, single-select, price deltas
- `orders` — restaurant_id, daily per-restaurant order_number, type (dine_in/takeaway), status (`pending_payment → paid → in_progress → ready → completed` / `cancelled`), total_øre, idempotency_key, created_at
- `order_items` — snapshot of name + unit price at order time, quantity
- `order_item_modifications` — removed/added ingredients and chosen options, with price snapshot

Orders snapshot names/prices so later menu edits never corrupt history.

## Security & multi-tenancy (core requirement)

- **RLS on every table**, keyed on `restaurant_id` — tenant isolation enforced inside Postgres; an app-code bug cannot leak another restaurant's data.
- **Server-side price computation**: the kiosk sends item IDs + modification IDs only; a Postgres function (RPC) recomputes the total, validates availability, and creates order + lines + modifications atomically in one transaction, assigning the daily order number.
- **Device pairing**: admin generates a short-lived pairing code in the dashboard; the device exchanges it for a scoped credential that can only read that restaurant's menu and create/read its own orders.
- **Idempotency key** on order creation (double-tap cannot duplicate an order).
- Rate limiting on order creation; Zod validation on all inputs; no service-role key in any client; Supabase Auth for admin users.

## KDS

Realtime board (Supabase Realtime subscription on `orders`): columns **New → In progress → Ready**, tap to advance status, sound alert on new order, shows dine-in/takeaway and all modifications. Designed for a kitchen tablet.

## Admin dashboard

- Menu CRUD: categories, items, ingredients/extras, option groups, prices, images (Supabase Storage), active/inactive toggles
- Order history and status overview
- Device pairing management (kiosks + KDS)
- Restaurant settings (name, branding, languages)

## i18n

Menu content stored as `{da, en}` jsonb; app UI strings via next-intl. Danish default, English toggle on the kiosk.

## Build order

**Goal for v1 = Demo MVP** (user confirmed): something Yusuf can demo to Loomis Pay and Burger Klubben on two tablets. Stages 1–3 deliver that; admin and polish follow after.

0. **Docs first** — copy all discussion answers (this file's appendix) into `kiosk skærm/docs/` as clickable files (user preference)
1. **Foundation** — Next.js project setup, Supabase schema + migrations, RLS policies, auth, seed data for a demo restaurant ("Demo Burger" with realistic Danish menu)
2. **Kiosk flow** — menu browsing, item customization, basket, mock checkout, order confirmation, idle reset
3. **KDS** — realtime order board with status advancement — **← Demo MVP milestone: two browser windows / tablets, order flows live from kiosk to kitchen**
4. **Admin** — menu management, orders, device pairing, settings
5. **Polish** — full i18n, images, resilience (retry on network errors), Playwright e2e

## Verification

- SQL/pgTAP tests proving RLS isolation between two seeded restaurants
- Unit tests on the pricing/order-creation Postgres function (totals, extras, idempotency)
- Playwright e2e: full kiosk flow from start screen to order confirmation, and order appearing on the KDS
- Manual run: `npm run dev`, walk through kiosk → order → KDS on two browser windows

---
---

# APPENDIX — Discussion notes (in plain language, for Yusuf)

*These are the answers from our strategy discussion. They will be moved into `docs/SÅDAN-VIRKER-DET.md` when building starts.*

**Working agreement (user preference):** All substantial answers, lists, and plan explanations must be saved as markdown files inside `/Users/bamsefar/Desktop/kiosk skærm/docs/` so Yusuf can click them in VS Code — never rely on chat history. First action after exiting plan mode: copy this appendix into `docs/` there.

## What could go wrong — honest risks

- **Internet drops mid-order:** the kiosk shows a friendly "connection lost, trying again" screen and keeps the customer's basket in the tablet's memory. When wifi returns, it continues. The double-tap protection means a flaky connection can never create the same order twice. Worst case: the customer orders at the counter.
- **Tablet crashes during lunch rush:** the kiosk app auto-restarts into kiosk mode by itself. Nothing is lost — orders live in the cloud, not on the tablet. Rule for every restaurant: the kiosk *adds* capacity, the counter stays as fallback.
- **Cloud provider downtime:** if Supabase or Vercel goes down, every restaurant is affected at once — the flip side of everyone sharing one system. These providers run at roughly 99.9%+ uptime (minutes per month), which is why we pick big boring providers. We'll set up monitoring so you get an alert before restaurants call.
- **Kitchen misses an order:** sound alert on new orders; orders that sit untouched get visually loud on the kitchen screen. Later: receipt printer as backup.
- **Data breach:** tenant isolation is enforced by the database itself, we never touch card numbers (the payment terminal does), and kiosk orders contain almost no personal data — which also makes GDPR light.
- **The biggest risk isn't technical:** building too much before real restaurant feedback. That's why stage 1 is a demoable kiosk, not a finished platform.

## Your role while I build

1. **Create three free accounts** (I'll walk you through each): GitHub (where code lives), Supabase (database), Vercel (hosting). ~20 minutes, browser signups.
2. **Be the taste-tester:** after each stage you get a link — click through like a customer, try to break it. If something confuses you, it confuses a customer. Your non-technical eye is an asset.
3. **Business decisions:** product name, demo menu content (ideally Burger Klubben's real menu — take photos of it), pricing.
4. **In parallel:** book the Loomis Pay meeting, talk to 3–5 restaurant owners about what annoys them.

## Go-to-market strategy

- **Niche down hard:** burger/kebab/pizza/shawarma independents in one city first. Same menu structure, same pain, word travels between owners.
- **The demo is the pitch:** walk in with a tablet, hand it to the owner, let them order in 2 minutes. No slides.
- **The killer stat:** kiosks lift the average order 20–30% (they never forget to ask "vil du have bacon på?", and customers order more without a queue behind them). One pilot restaurant proving that number beats any marketing.
- **Burger Klubben = free/cheap pilot** in exchange for being the showcase and sharing their numbers.
- **Loomis Pay as a distribution partner, not just supplier:** they already sell payment terminals to your exact target restaurants. If they bundle your kiosk with their terminal, they sell for you. Frame the meeting that way.
- **Pricing:** flat monthly fee per location (500–1.000 kr/md range), **no percentage of revenue** — owners resent revenue-share (it's what takeaway platforms do to them), so flat pricing is itself a selling point.

## Competitors in Denmark (verify with fresh research before the Loomis meeting)

- **Flipdish** — international, kiosks + online ordering, proprietary hardware, enterprise-ish pricing.
- **QuickOrder / OnlinePOS** — Danish POS companies; kiosk is an add-on to their paid POS.
- **OrderYOYO** — Danish, online takeaway ordering with revenue-share, not really kiosks.
- **Ordr / Favrit** — Nordic QR-code table ordering (phone-based, not kiosk screens).

Their common weaknesses you exploit: they require buying *their* POS or hardware, long contracts, kiosk treated as an upsell. You: works on any tablet, kiosk-first, flat price, Danish founder who shows up in person.

## AI ideas — where it actually creates advantage

Two with real, immediate sales impact:

1. **AI menu import** ⭐ — restaurant photographs their paper menu; AI builds the entire digital menu (categories, items, prices, ingredients, Danish + English) in minutes. Onboarding drops from hours to minutes and it's a jaw-drop demo moment: "Take a photo of your menu… and it's a kiosk."
2. **Smart upsell** ⭐ — the kiosk suggests "add fries + drink for 25 kr?" based on the basket. Start with simple owner-set rules, later learn from order history. This directly drives the 20–30% ticket lift — the feature that pays the restaurant's subscription by itself.

Worth doing later: automatic menu translation (da → en → de/ar for tourists), a weekly plain-language AI report for owners ("your bestseller dipped 15% on Tuesdays; bacon is your best-earning extra"), AI-assisted allergen labeling (assistive only — the owner confirms). Resist AI for AI's sake everywhere else.

## Navn, brand og domæne

**Vigtigste indsigt først:** dit brand er et **B2B-brand**. Kunderne i restauranten ser *restaurantens* navn og logo på kioskskærmen — ikke dit. Dit navn skal virke over for restaurantejere og partnere som Loomis Pay: troværdigt, nemt at sige i telefonen, nemt at google.

**Krav til et godt navn:**
- Kort, let at udtale på dansk OG engelsk (så det holder ved nordisk ekspansion)
- `.dk`-domænet skal være ledigt (tjek på dk-hostmaster.dk) — og gerne `.com`
- Undgå ordet "kiosk" alene — på dansk betyder det også en bladkiosk, og det er svært at eje som brand

**Idéer at tage udgangspunkt i** (tjek selv tilgængelighed — jeg kan ikke garantere de er ledige):
- Baseret på "bestil": **Bestillo**, **Bestilly**
- Baseret på funktionen: **TapMenu**, **Menulo**, **Ordino**
- Dansk-klingende: **Kvikk**, **Skærmbestilling** (beskrivende, godt til SEO men svagt som brand)

**Praktisk tjekliste:** 1) find 3-5 kandidater, 2) tjek .dk-domæne + .com, 3) tjek at navnet ikke er optaget i CVR-registret (virk.dk) og som varemærke (dkpto.dk), 4) registrér virksomhed på virk.dk — enkeltmandsvirksomhed er gratis og fint til at starte; ApS kræver indskudskapital (tjek aktuelt krav) men beskytter din privatøkonomi og ser mere seriøst ud over for partnere. Til pilotfasen er enkeltmandsvirksomhed nok.

## Prissætning i detaljer

**Dine omkostninger** (det vigtige: de er næsten flade):
- Infrastruktur (Supabase + Vercel betalte planer): ca. 350 kr/md **i alt** — ikke per restaurant. Dækker komfortabelt de første mange restauranter.
- Marginal omkostning per ekstra restaurant: få kroner om måneden.
- AI-features (menuimport): få kroner per import — engangsudgift per kunde.
- Din reelle omkostning er **din tid**: onboarding, support, salg.

**Foreslået prismodel:**
- **599 kr/md per lokation** — inkl. 1 kiosk + køkkenskærm + admin
- **+150 kr/md per ekstra kiosk**
- **Oprettelse: 0–2.500 kr** (frafaldes for piloter — "gratis opsætning" er et stærkt salgsargument tidligt)
- **Hardware: restauranten køber selv** (du anbefaler konkrete modeller) — så binder du ingen penge i lager
- **Ingen omsætningsandel.** Punktum. Det er dit tydeligste modtræk mod takeaway-platformernes 10-30%.

**Regnestykket** (månedlig omsætning ved 599 kr/md):
| Restauranter | Din omsætning/md | Dine infra-udgifter/md |
|---|---|---|
| 10 | ~6.000 kr | ~350 kr |
| 50 | ~30.000 kr | ~1.000 kr |
| 100 | ~60.000 kr | ~2.000 kr |

Ved 50 restauranter er det en levevej. Det afgørende nøgletal er ikke salg men **churn** (hvor mange siger op) — derfor betaler god onboarding og support sig direkte.

**Værdi-ankeret når du sælger:** en restaurant med 30.000 kr i ugentlig omsætning, der får 20% større gennemsnitsordrer via kiosken, tjener **tusindvis af kroner ekstra om måneden**. Mod en pris på 599 kr. Sælg aldrig på prisen — sælg på det regnestykke.

## Vejen til Loomis Pay-mødet

**Tidslinje (cirka, efter vi begynder at bygge):**
- **Uge 1–2:** fundament + hele kiosk-flowet med mock-betaling → du kan tage en demo i hånden
- **Uge 3:** køkkenskærmen + polering; "Demo Burger"-restaurant med flotte billeder og realistisk menu
- **Uge 4:** let admin-dashboard + generalprøve af demoen → **book mødet her**

**Klar før mødet:**
- To tablets: én som kiosk, én som køkkenskærm (det levende øjeblik hvor ordren popper op er hele demoen)
- En backup-video af demoen på din telefon (hvis deres wifi driller)
- En one-pager (én side: hvad det er, hvem det er til, hvor de passer ind) — den laver jeg til dig
- Et 3-minutters manuskript: 2 min kundeflow → tryk "Betal" → *"og lige her er hullet, der har form som jeres terminal"* → ordren rammer køkkenskærmen

**Hvad du beder dem om (konkret og realistisk):**
1. Adgang til deres integrations-dokumentation og en **testterminal**
2. En teknisk kontaktperson
3. Én fælles pilot (Burger Klubben) hvor deres terminal + din kiosk kører sammen
4. Det store spørgsmål til sidst: *"I sælger terminaler til præcis mine kunder — kunne I se jer selv tilbyde kiosken sammen med terminalen?"* (distribution)

Du beder dem ikke om penge. Du tilbyder dem en grund til, at restauranter vælger *deres* terminal. Det er derfor mødet er interessant for dem.

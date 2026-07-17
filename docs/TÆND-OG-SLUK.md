# Sådan tænder og slukker du hele systemet selv

*Din enkle "start/stop"-guide. Systemet består af to dele, der skal køre samtidig: **databasen** (kører i Docker) og **web-serveren** (`npm run dev`).*

---

## ▶️ SÅDAN STARTER DU (hver gang du vil bruge det)

1. **Åbn Docker Desktop** (hvalen i menulinjen). Vent til der står "Docker Desktop is running".

2. **Åbn Terminal** og gå ind i projektmappen — kopiér denne linje:
   ```
   cd "/Users/bamsefar/Desktop/kiosk skærm"
   ```
   Tjek: der skal stå `kiosk skærm %` til sidst i terminalen — **ikke** `~ %`.

3. **Start databasen** (springer selv over, hvis den allerede kører):
   ```
   npx supabase start
   ```

4. **Start web-serveren:**
   ```
   npm run dev
   ```
   Vent på **"Ready"**. **Lad dette terminal-vindue stå åbent** — lukker du det, stopper hjemmesiden.

5. **Åbn i browseren** (første besøg på hver side tager 1-3 sek., derefter er den lynhurtig):

   | Hvad | Adresse | Login |
   |---|---|---|
   | Kiosk (kunde) | `http://localhost:3000/kiosk/demo-burger` | – |
   | Køkkenskærm | `http://localhost:3000/kds/demo-burger` | – |
   | Admin | `http://localhost:3000/admin/login` | `ejer@demoburger.dk` / `demo1234` |

*(Kører du en helt frisk database, så kør også `npm run seed:devices` og `npm run seed:admin` én gang — se `DEMO-KLAR.md`.)*

---

## ⏹️ SÅDAN SLUKKER DU

1. **Stop web-serveren:** klik i terminal-vinduet med `npm run dev` og tryk **Ctrl + C** (hold Ctrl nede og tryk C). Serveren stopper.

2. **Stop databasen** (valgfrit — den kan også bare blive kørende):
   ```
   npx supabase stop
   ```
   Dette slukker databasen pænt uden at slette data.

3. **Luk Docker Desktop** (valgfrit): klik på hvalen i menulinjen → "Quit Docker Desktop". Det frigør computerens ressourcer, når du ikke bruger systemet.

> **Bemærk:** Dine data (menu, ordrer, indstillinger) forsvinder IKKE, når du slukker. De ligger gemt og er der igen næste gang du starter.

---

## 🐢 Hvis siderne bliver langsomme eller viser "Internal Server Error"

Det er næsten altid **for lidt fri diskplads** (databasen fryser, når disken er næsten fuld). Sådan tjekker og løser du:

1. Tjek fri plads:  → Systemindstillinger → Generelt → Lagring.
2. Har du under ~5 GB fri, så ryd op (tøm papirkurv, brug Apples Lagrings-værktøj) til du har mindst 5-10 GB.
3. En **genstart af Mac'en** rydder ofte flere GB og giver alt en frisk start.
4. Start så systemet igen som beskrevet ovenfor.

*(Teknisk detalje, hvis nogen hjælper dig: web-serveren laver en cache-mappe `.next`, der kan vokse til ~1 GB. Den er sikker at slette — `rm -rf .next` i projektmappen — og bygges automatisk igen.)*

---

## 💡 Genvej i en Claude Code-session
Du kan altid bare skrive **"gør demoen klar"** eller **"start systemet"**, så ordner assistenten alle trinene for dig.

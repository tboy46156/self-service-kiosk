# How the Kiosk System Works — Plain-Language Guide

*Everything we've discussed, saved here so you can always find it. No coding knowledge needed.*

---

## What the system is

Think of it like **Shopify, but for restaurant kiosks**. One system on the internet that many restaurants share — each restaurant gets its own login, own menu, own orders, and can never see another restaurant's data.

- The whole thing is **one website living in the cloud** (on rented servers — nothing installed in any restaurant).
- A kiosk is just **a touchscreen tablet showing a web page**. Open the web address on any tablet, and it becomes a kiosk.
- When you improve something, **every restaurant gets the update instantly**, because they're all viewing your one website.

---

## How the tech fits together

Your system has four parts, like roles in a business:

**The database (Supabase)** — a giant, extremely organized filing cabinet on the internet. Every menu, price, order, and login lives there. Supabase also provides:
- a **security guard** (checks who may log in and see what), and
- a **megaphone** (the instant a new order is filed, it shouts to the kitchen screen — that's how orders appear live).

**Next.js** — the tool we use to build the web pages people see and touch: the kiosk screen, the kitchen screen, the admin dashboard. Not something you buy — it's the carpentry technique used to build the interior.

**Vercel** — the hosting. A company whose computers show your website to the world 24/7. Like renting the building your business sits in.

**The journey of one order:**
1. A finger taps "Bestil" on the kiosk.
2. The kiosk sends "1 cheeseburger, no onion, extra bacon" to the database.
3. The database *itself* looks up the real prices (it never trusts the screen — a manipulated tablet can't cheat the price), saves the order, and stamps it order number 47.
4. The megaphone announces it.
5. The kitchen tablet beeps and shows order 47.

**Security in one sentence:** every restaurant's data is in a locked drawer, and the *filing cabinet itself* enforces the locks — so even a coding mistake in the website could never let Burger Klubben see another restaurant's orders.

---

## Demoing to Loomis Pay

1. Beforehand, create a fake restaurant in your system — "Demo Burger" — with a nice menu, photos, prices.
2. Bring **two tablets**. Tablet 1 opens the kiosk web address. Tablet 2 opens the kitchen screen (KDS).
3. In the meeting, tap through tablet 1 like a customer: *Spis her* → pick a burger → remove onion, add bacon → basket → pay. The moment you press pay, **the order pops up on tablet 2 with a sound**. That live moment is your "wow".
4. The payment step is a **deliberate empty slot**. You literally tell Loomis Pay: *"This is where you go."* For a payments company, seeing a working kiosk with a hole shaped exactly like their product is the ideal pitch.

You could even demo from your phone — it's just a web page. But two tablets side by side sells the story.

---

## Onboarding a real restaurant (e.g. Burger Klubben)

1. **You create their restaurant** in the system — takes a minute. They get a login to their admin dashboard.
2. **Someone enters their menu** — categories, items, prices, removable ingredients, paid extras, photos. For your first customers, *you* do this as part of onboarding; later, restaurants do it themselves.
3. **Hardware:** a touchscreen for customers and a cheap tablet for the kitchen (see hardware section below).
4. **Pairing:** on the customer screen, open your web address and type a short code from their dashboard — like pairing a Chromecast. Now that screen *is* Burger Klubben's kiosk and can only ever see their menu and orders.
5. Done. Restaurant number two, three, fifty — same steps, no new code.

---

## Hardware & installation day

- **Customer kiosk:** anything from a Samsung tablet (~1.000–1.500 kr) in a floor/counter stand, up to a proper 15–24" touchscreen kiosk enclosure (5.000–15.000 kr) for the full McDonald's look. Same web page either way. A small "kiosk mode" app (e.g. Fully Kiosk, ~80 kr) locks the tablet so customers can't exit to YouTube.
- **Kitchen:** any cheap tablet in a splash-proof mount near the prep area.
- **Internet:** the restaurant's normal wifi is fine.

**Installation day at Burger Klubben:** menu entered the week before. You arrive with the tablet, mount it, connect to their wifi, open your web address, type the 6-character pairing code — the tablet is now their kiosk. Repeat for the kitchen tablet. Place one test order, watch it hit the kitchen screen. 15 minutes of staff training (advancing orders on the kitchen screen, marking items sold out). Whole visit: about an hour.

---

## Payments & Loomis Pay

Kiosks in Denmark take payment two ways:

1. **A card terminal mounted next to the screen** — customer taps card/phone on a physical terminal, like at McDonald's. This is Loomis Pay's world: they provide the terminal *and* handle the card processing.
2. **On-screen payment** — e.g. a MobilePay QR code. No hardware, but slower at a kiosk.

**How the integration works** (a conversation between machines): customer presses **Betal** → your system tells the terminal "charge 127 kr" → the terminal handles the card tap and all the banking → reports back "paid" → your system releases the order to the kitchen. Your code never touches card numbers — that keeps you out of the heaviest regulation.

**Why payment is deferred:** integrating a provider isn't mainly coding — it requires a signed agreement, test terminals, and their approval process. You can't start that paperwork until you have something to show. So: build everything else, demo with a fake "Betal" button, use the demo to *get* the Loomis Pay agreement. Because the checkout is built as an empty socket, their terminal plugs in later without rebuilding anything.

---

## What it costs you to run

At the start: roughly free to a few hundred kroner per month (Supabase and Vercel have free tiers that comfortably handle demos and first pilot restaurants). Costs only grow when real usage grows — the good problem.

One honest caveat: a kiosk is a web page, so it needs internet. Restaurants have wifi, but a later improvement is making the kiosk tolerate short dropouts gracefully.

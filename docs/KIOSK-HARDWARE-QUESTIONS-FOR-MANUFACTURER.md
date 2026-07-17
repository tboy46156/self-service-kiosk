# Questions to ask the kiosk hardware manufacturer

Use this as a script. Ask each question, write down their answer, and compare it to the "good answer" / "red flag" columns below to know if you should keep talking to them or move on.

## Core specs

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 1 | "How much RAM does the unit have — 2GB, 3GB, or 4GB+?" | The app runs inside a browser/WebView with a live connection (Realtime) to the backend and an image-heavy menu. Low RAM = lag or the app getting killed by Android. | **4GB or more.** 3GB is acceptable as a minimum. | 2GB or less — walk away or ask for the 4GB variant. |
| 2 | "How much internal storage — 16GB, 32GB, 64GB?" | Storage isn't the bottleneck for this app (it's fetched over the network, not installed as a big bundle), so you don't need to overspend here. | 16–32GB is plenty. | N/A — this one's not a dealbreaker either way, just don't pay extra for 128GB+ you don't need. |
| 3 | "What Android version does it ship with — and can it be updated?" | Older Android = old security patches, which matters once real payments are involved. | **Android 13 or 14.** | Android 11 or older with no update path — ask if a newer OS build is available. |
| 4 | "Does it include Google Play Services / Google Mobile Services (GMS)?" | Many cheap white-label Android boards strip this out to save licensing cost. Without it, WebView can't auto-update and most kiosk-lock apps (e.g. Fully Kiosk Browser) won't install properly. | "Yes, GMS certified." | "No" or "we're not sure" — this is a serious red flag, don't proceed without clarifying. |
| 5 | "What CPU/chipset is in the unit?" | Bottom-tier chips (~1.3GHz quad-core) will make an animated ordering screen feel sluggish. | A named mid-tier chipset (e.g. decent MediaTek, Rockchip, or Snapdragon-class) they can point to a spec sheet for. | Vague answer like "fast processor" with no chipset name, or a chip you can't find any reviews/specs for online. |

### Answers received (2026-07-16)
Manufacturer's answer: *"Android, RK3568, 4+32G"*

**Verdict: good, passes questions 1, 2, and 5.** RK3568 is a real, named Rockchip chipset built specifically for commercial kiosk/POS-style devices — verifiable, not a vague "fast processor" claim. 4GB RAM + 32GB storage matches the recommended spec exactly (4GB+ RAM, 16–32GB storage).

## Printer

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 6 | "Is the built-in printer standard ESC/POS thermal, or a proprietary system?" | ESC/POS is the industry standard receipt printer language — almost anything can talk to it. Proprietary means you're locked into their special software forever. | "Yes, standard ESC/POS." | "It uses our own SDK/app" — means you depend on them for every future software change. |
| 7 | "How does a web app (running in a browser) trigger a print — is the printer reachable over network/IP, or only through your native Android app?" | A plain website in a browser can't talk to hardware directly. You need either the printer reachable over the local network (so your backend can send it a print job), or a small native Android wrapper app that bridges the browser to the printer. | They can explain a network/IP printing method, OR confirm they can help build/provide a thin wrapper app. | "You'll have to figure that out yourself" or they don't understand the question — means expensive custom work later. |

### Answer received (2026-07-16)
Manufacturer's answer: *"The default is USB and RS232 serial ports, but we can also support an Ethernet port. However, the USB interface has a faster printing speed."*

**What this means:** USB/RS232 (the default) cannot be reached by a browser-based web app at all — those only work through a native Android app with direct hardware access, which is extra software you'd have to build and maintain. **Ethernet is the option to choose** — once networked, the printer gets an IP address and your backend can send it print jobs directly, no native app needed. The USB speed advantage doesn't matter here (short receipts, not high-volume printing).

**Follow-up questions to ask them:**
1. Does the Ethernet configuration support raw ESC/POS printing over TCP (usually port 9100) — the standard way networked receipt printers accept jobs?
2. Does the Ethernet printer support a static IP, or only DHCP? (Static IP is preferred so the system always knows which printer to send to.)
3. Does choosing Ethernet over USB/RS232 cost extra?

## QR scanner

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 8 | "Is the QR scanner accessible through a documented API or Android intent, so our own app/website can use it?" | You may want to use the scanner later (e.g. table QR codes, loyalty). If it's locked to their own scanning app, you can't use it for anything else. | "Yes, here's the API/intent documentation." | "It only works with our pre-installed scanning app" — means it's decorative for your purposes. |

## Kiosk lock-down

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 9 | "Does the device support Android Lock Task Mode, or come with a kiosk launcher / MDM tool pre-installed?" | Without this, a customer could accidentally (or on purpose) back out of your ordering app into the raw Android home screen or settings. | "Yes, it comes with [named kiosk launcher] and supports Lock Task Mode." | "No, but you can install one" — not a dealbreaker, but means extra setup work on your end (Fully Kiosk Browser is a common one to install yourself). |

## Payments

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 10 | "Is this device meant to also process card payments, or is it only for the ordering screen?" | Don't assume this all-in-one unit can double as your Loomis Pay card terminal. Payment terminals usually need their own certification (PCI, EMV) that a generic kiosk board won't have. | "This is for ordering only — you'll connect a separate certified payment terminal." | They claim it can process payments itself without mentioning any certification — be very skeptical, this is a compliance risk. |

## Business / support

| # | Question to ask | Why it matters | Good answer | Red flag |
|---|---|---|---|---|
| 11 | "Have you shipped these to the EU/Denmark before, and is the unit CE certified?" | CE certification is a legal requirement to sell/use electronics in the EU. Shipping history tells you if they know the paperwork. | "Yes, CE certified, here's the documentation" + examples of EU customers. | No CE certificate available, or they're vague about it — could mean customs problems or it's technically illegal to deploy. |
| 12 | "What's the warranty period, and what happens if a unit fails after 3–6 months?" | The real risk with sourcing hardware from overseas isn't the spec sheet, it's getting support after the sale. | Clear warranty terms (e.g. 12 months) and a described replacement/repair process. | Vague or no warranty answer. |
| 13 | "Can we get one sample unit before committing to a larger order?" | Lets you test everything above (RAM, printer, scanner, lock mode) in real life before you commit money to a batch. | "Yes, samples available" (possibly at a small cost). | "No samples, minimum order is [large number] units" — higher risk, negotiate or look elsewhere. |
| 14 | "What's the lead time, and do you handle EU customs/import, or is that on us?" | Affects your timeline for the Burger Klubben pilot and your total landed cost (customs/import duties can add a lot). | Clear lead time + clarity on who handles customs. | Vague timeline, or customs surprises left entirely to you with no guidance. |

## Nice-to-have (worth asking, not dealbreakers)

- **Screen size and resolution** — confirm it matches what you designed the ordering UI for (e.g. 15.6" or 21.5", touch-optimized resolution).
- **Touch panel type** — capacitive (like a phone) is far better than resistive (older, needs harder presses) for a customer-facing kiosk.
- **Mounting options** — does it come with a stand, wall-mount, or VESA mount, depending on where it'll sit in the restaurant?
- **Power delivery** — standard power brick, or PoE (Power over Ethernet)? PoE is cleaner for wiring but needs a PoE-capable network switch.
- **Screen brightness (nits)** — matters if it'll sit near a window or outside; low-brightness screens wash out in daylight.

## How to use this
Go through questions 1–10 first — those are the ones that decide whether the unit can even run and operate your specific app correctly. Questions 11–14 decide whether it's safe and practical to actually buy from this manufacturer. If you get more than one or two red flags in the first ten, it's worth asking for a different model/config or trying another supplier rather than trying to work around it after the units arrive.

# SportsAlgo website — handover

This folder is the new SportsAlgo website: all seven pages, light/dark mode, the logo intro, client logos, the badminton sneak peek, and the booking flow with **WhatsApp (Level 1)** and a **Google Maps ground picker**.

It runs as a plain static site with no backend. Bookings, school/venue quote requests and contact-form messages all reach SportsAlgo as **pre-filled WhatsApp messages** to the business number.

```
site/               ← deploy this folder (it is the live website)
  index.html        home page
  Main / Services / Process / About / FAQ / Contact / Book .dc.html
  site-config.js    ← THE ONLY FILE TO EDIT: WhatsApp number + Google Maps key
  maps.js           Google Maps ground picker (booking page)
  support.js        small runtime that renders the pages
  _blob/            logos, badminton video, cover image
  vercel.json       pretty URLs (/services, /book …) and caching
source/             editable page sources (.dc.html) — edit these, then rebuild
tools/build.py      rebuilds site/ from source/
```

---

## 1. Go live in 15 minutes (as-is)

1. Fill in `site/site-config.js` (section 2 and 3 below).
2. Vercel → **Add New → Project** → upload or connect a repo containing the `site/` folder. Framework preset: **Other**. No build command. Output directory: `site` (or the repo root if you put the files there).
3. Open the preview URL and run through the checks in section 6.
4. Vercel → Project → **Settings → Domains** → add `sportsalgo.in` and `www.sportsalgo.in`. Vercel shows the exact DNS records (an A record for the root, a CNAME for www). Add them at the domain registrar. It usually takes effect within an hour, and HTTPS is automatic.

If you'd rather merge it into the existing `sportsalgo-frontend` project, see section 5.

---

## 2. WhatsApp (Level 1 — click-to-chat, free)

In `site/site-config.js`:

```js
WHATSAPP_NUMBER: '91XXXXXXXXXX',   // country code + number, digits only
```

What it does:

| Where | What gets sent |
|---|---|
| Booking form (team/player) | Reference no., service, sport (with racquet discount), date, kick-off, peak/off-peak, hours, ground (+ Google Maps pin link if given), estimated total and advance, name, team, phone, email, notes |
| Booking form (school/venue/academy) | Organisation, venue, contact + role, phone, email, service, sports, event name, every date with its hours, total hours, notes |
| Contact form | Topic, name, email, phone, message |
| Floating green button, "WhatsApp us" links | A short greeting |

On submit the site opens WhatsApp (app on mobile, WhatsApp Web on desktop) with the message typed out. **The visitor still has to tap Send.** The confirmation screen says so and has a button to reopen it.

Tip for the team: use the **WhatsApp Business app** on this number. Set up a "New booking" label and quick replies for "Slot confirmed + UPI details".

---

## 3. Google Maps ground picker

Shown on the booking page when a visitor picks **"Another ground"**: search suggestions as they type, a map with a red pin they can drag, tap-to-pin, and "Use my location". The pin goes into the WhatsApp message as a Google Maps link.

Setup (needs a billing card, so the owner has to do it):

1. https://console.cloud.google.com → create project **"SportsAlgo Website"** → attach a billing account.
2. **APIs & Services → Library** → enable:
   - Maps JavaScript API
   - Places API (New)
   - Geocoding API
3. **APIs & Services → Credentials → Create credentials → API key**. Then edit the key:
   - Application restrictions → **Websites**: `https://sportsalgo.in/*`, `https://www.sportsalgo.in/*`, and the Vercel preview domain (e.g. `https://*.vercel.app/*`)
   - API restrictions → restrict to the three APIs above
4. Optional but recommended: **Google Maps Platform → Map Management → Create Map ID** (JavaScript, Vector). Without one the site uses Google's `DEMO_MAP_ID`, which is fine for testing.
5. **Billing → Budgets & alerts** → set a monthly alert, for example ₹500.
6. Paste into `site/site-config.js`:

```js
GOOGLE_MAPS_API_KEY: 'AIza…',
GOOGLE_MAPS_MAP_ID: 'abc123…'   // optional
```

Without a key the site still works: visitors type the ground name, and "Use my location" still sends their coordinates as a Maps link.

The key is visible in the browser by design (all Maps JavaScript keys are). The website restriction in step 3 is what protects it.

---

## 4. Things to confirm before launch

| Item | Where to change it |
|---|---|
| WhatsApp number | `site-config.js` |
| Office address. The site shows "Sector 9, Rohini, Delhi 110085". The old site said "Plot 52, Sahyog Cooperative", but the registered address is G-5, Block G, Sahyog Apartment — confirm which | `source/Footer.dc.html`, `source/About.dc.html`, `source/Contact.dc.html` |
| Recent grounds on the booking page (currently Claygrounds Faridabad, The Den Ghitorni, Adidas Base Chhatarpur, Gallant Play Arena) | `source/Book.dc.html` → `var G = [...]` |
| Pricing assumptions: off-peak = weekdays before 5pm; Highlights off-peak ₹1,500; racquet 25% stacks with off-peak | `source/Book.dc.html` (`S`, `offPeak`), plus text in Main, Services, Process and FAQ |
| Original logo files (current ones were cut from Canva previews) | replace files in `site/_blob/` (same file names) |
| Policy pages (Privacy, Terms, Refund, Service). The footer links are placeholders (`#privacy` …) | add pages, update `source/Footer.dc.html` and the booking consent text |
| Phone 011-79646609 and email sportsalgo.in@gmail.com | Footer, Contact, FAQ, Book |
| The old site's footer had an "Admin console" link. It was left out on purpose — keep admin tools off the public site | — |

---

## 5. Merging into the existing booking system (later)

When the existing backend should receive bookings directly (database, email, admin panel), edit `source/Book.dc.html`:

- `submit` (team booking) and `submitOrg` (school/venue) each build a `lines` array and call `openWa(msg)`.
- Add a `fetch('/api/bookings', { method: 'POST', body: JSON.stringify({...}) })` with the same fields before `openWa`. Keep WhatsApp as the confirmation step, or remove it once the backend sends its own confirmations.
- Form field names: `name, team, phone, email, notes, whatsapp_ok, ground_other`. Org form: `org_name, venue, contact_name, role, phone, email, event_name, notes`. The service, sport, date, time, hours, ground and per-day dates are held in component state (`st`), and the pin is in `window.SA_SELECTED_PLACE`.

**Porting to React/Next.js:** each `.dc.html` is one page. The markup is plain HTML with inline styles. `{{…}}` holes come from `renderVals()`, and `<sc-for>` / `<sc-if>` are loops and conditionals. Theme colours are CSS variables (`--bg`, `--fg`, `--ink`, `--tile` …) switched by `data-theme="light"` on `<html>`. A port can copy the markup almost directly.

---

## 6. Launch checklist

- [ ] Home: logo intro plays once, headline types, logo tiles load. Light/dark switch (sun/moon in the menu) works and is remembered across pages
- [ ] Badminton video plays (muted) and the four jump buttons seek to 0:00, 0:09, 0:14 and 1:18
- [ ] Booking → pick a date and time and check the peak/off-peak note and total update. Pick Badminton and check −25%
- [ ] Booking → "Another ground" → map appears, suggestions show while typing, pin drags, "Use my location" works
- [ ] Booking submit opens WhatsApp to the right number with all details
- [ ] School/venue form: add/remove dates, submit opens WhatsApp with every date
- [ ] Contact form opens WhatsApp with the topic and message
- [ ] /services, /book, /faq etc. open directly (no 404) — handled by `vercel.json`
- [ ] Check on a phone (iPhone and Android): the ☰ menu opens and closes, the green WhatsApp button stays bottom-right on Home, the booking total bar shows at the bottom of Book and hides when you reach "Send booking request", date/time pickers open, nothing scrolls sideways

**Phone layout notes.** Under 900px wide the pill nav is replaced by a ☰ menu (`<details class="sa-menu">` in `Nav.dc.html`; `support.js` closes it on an outside tap). Under 640px each page's second `<style>` block (marked `---- phones ----`) tightens section padding by matching the inline `padding:` values. If you change a section's padding in the markup, update the matching line there too. Inputs are forced to 16px on phones so iOS doesn't zoom when a field is tapped.

## 7. Editing and rebuilding

Edit files in `source/`, then from this folder run:

```
python3 tools/build.py
```

This rewrites the pages in `site/` (each page carries its own source, so the site works without a server and opens by double-click). New images or videos go in `site/_blob/`. Reference them in source as `/_blob/<name-without-extension>`; for anything other than `.png`, add the extension to `BLOB_EXT` in `site/support.js`.

Known limitation: on the booking page the map is re-created whenever the form re-renders, for example when changing hours. It keeps the pin, but each re-creation counts as a map load. A React port removes this.

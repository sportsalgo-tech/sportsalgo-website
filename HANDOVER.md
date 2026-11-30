# SportsAlgo website — handover

This folder is the new SportsAlgo website: all seven pages, light/dark mode, the logo intro, client logos, the badminton sneak peek, and the booking flow with **WhatsApp (Level 1)**, a **map ground picker** (OpenStreetMap, no key or billing needed) and a **booking log in Google Sheets** that works as the admin panel.

It runs as a plain static site with no backend server. Bookings, school/venue quote requests and contact-form messages reach SportsAlgo two ways at once: as **pre-filled WhatsApp messages** to the business number (+91 92058 98007, already set), and as **rows in the Google Sheet** "SportsAlgo — Website Bookings" (once its URL is added, see section 3b).

```
site/               ← deploy this folder (it is the live website)
  index.html        home page
  Main / Services / Process / About / FAQ / Contact / Book .dc.html
  site-config.js    ← THE ONLY FILE TO EDIT: WhatsApp number (set) + booking sheet URL
  maps.js           map ground picker (booking page): OpenStreetMap, no key
  booking-log.js    sends each request to the booking sheet
  vendor/leaflet/   map library (Leaflet 1.9.4, bundled so there's nothing extra to load)
  support.js        small runtime that renders the pages
  _blob/            logos, badminton video, cover image
  vercel.json       pretty URLs (/services, /book …) and caching
source/             editable page sources (.dc.html) — edit these, then rebuild
tools/build.py      rebuilds site/ from source/
admin/Code.gs       the booking sheet's script (paste into the sheet's Apps Script)
admin/SETUP.md      5-minute setup for the booking sheet
```

---

## 1. Go live in 15 minutes (as-is)

1. The WhatsApp number is already set. Set up the booking sheet and put its URL in `site/site-config.js` (section 3b). The site works without it, but requests then only go to WhatsApp.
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

## 3. Map ground picker (no key, no billing)

Shown on the booking page when a visitor picks **"Another ground"**: search suggestions as they type, a map with a red pin they can drag, tap-to-pin, and "Use my location". The pin goes into the WhatsApp message and the booking sheet as a Google Maps link, so the team opens it in Google Maps as usual.

Nothing to set up. It uses free OpenStreetMap services instead of Google Maps, so there is no API key and no card:

- Map: Leaflet 1.9.4 (bundled in `site/vendor/leaflet/`) with OpenStreetMap tiles. The © OpenStreetMap credit in the corner of the map is required. Leave it in.
- Search suggestions and address lookup: Photon (`photon.komoot.io`), a free OpenStreetMap search service. It is fair-use and has no uptime guarantee. If it's ever slow or down, the visitor just types the ground name and the booking still goes through.
- In dark mode the map tiles are colour-inverted to match the site.

Search is less complete than Google's for small private turfs. If that becomes a problem, Google Maps can be added later. It needs a Google Cloud billing account (the older version of `maps.js` in the v2 handover has that code).

---

## 3b. Booking log: Google Sheet (the admin panel)

Every booking, school/venue request and contact message is saved as a row in **SportsAlgo — Website Bookings** (in Sanidhya's Drive), with a Status dropdown, colour-coded statuses, a Dashboard tab and an email alert. Setup is in `admin/SETUP.md`: about 5 minutes, done once. The sheet is shared with you as an editor, so you can do it yourself. Alerts go to sanidhya494@gmail.com.

When it's done you get a Web app URL ending in `/exec`. Put it in `site/site-config.js`:

```js
BOOKINGS_SHEET_URL: 'https://script.google.com/macros/s/…/exec'
```

How it works: `booking-log.js` sends the request to that URL just before WhatsApp opens. It uses `navigator.sendBeacon`, so the request still goes through if the visitor jumps straight to WhatsApp. It needs no CORS setup. If the URL is blank or unreachable, the site carries on exactly as before.

## 4. Things to confirm before launch

| Item | Where to change it |
|---|---|
| WhatsApp number (set to +91 92058 98007) | `site-config.js` |
| Office address. The site shows "Sector 9, Rohini, Delhi 110085". The old site said "Plot 52, Sahyog Cooperative", but the registered address is G-5, Block G, Sahyog Apartment — confirm which | `source/Footer.dc.html`, `source/About.dc.html`, `source/Contact.dc.html` |
| Recent grounds on the booking page (currently Claygrounds Faridabad, The Den Ghitorni, Adidas Base Chhatarpur, Gallant Play Arena) | `source/Book.dc.html` → `var G = [...]` |
| Pricing assumptions: off-peak = weekdays before 5pm; Highlights off-peak ₹1,500; racquet 25% stacks with off-peak | `source/Book.dc.html` (`S`, `offPeak`), plus text in Main, Services, Process and FAQ |
| Original logo files (current ones were cut from Canva previews) | replace files in `site/_blob/` (same file names) |
| Policy pages (Privacy, Terms, Refund, Service). The footer links are placeholders (`#privacy` …) | add pages, update `source/Footer.dc.html` and the booking consent text |
| Phone 011-79646609 and email sportsalgo.in@gmail.com | Footer, Contact, FAQ, Book |
| The old site's footer had an "Admin console" link. It was left out on purpose — the booking sheet is the admin panel, and it stays off the public site | — |

---

## 5. Merging into the existing booking system (later)

The booking sheet covers bookings for now. If the existing backend should also receive them later (database, its own admin panel), edit `source/Book.dc.html`:

- `submit` (team booking) and `submitOrg` (school/venue) each build a `lines` array, call `window.SA_LOG(type, data)` (the booking sheet) and then `openWa(msg)`. The `data` object passed to `SA_LOG` has every field already named. Reuse it for your API call.
- Add a `fetch('/api/bookings', { method: 'POST', body: JSON.stringify({...}) })` with the same fields before `openWa`. Keep WhatsApp as the confirmation step, or remove it once the backend sends its own confirmations.
- Form field names: `name, team, phone, email, notes, whatsapp_ok, ground_other`. Org form: `org_name, venue, contact_name, role, phone, email, event_name, notes`. The service, sport, date, time, hours, ground and per-day dates are held in component state (`st`), and the pin is in `window.SA_SELECTED_PLACE`.

**Porting to React/Next.js:** each `.dc.html` is one page. The markup is plain HTML with inline styles. `{{…}}` holes come from `renderVals()`, and `<sc-for>` / `<sc-if>` are loops and conditionals. Theme colours are CSS variables (`--bg`, `--fg`, `--ink`, `--tile` …) switched by `data-theme="light"` on `<html>`. A port can copy the markup almost directly.

---

## 6. Launch checklist

- [ ] Home: logo intro plays once, headline types, logo tiles load. Light/dark switch (sun/moon in the menu) works and is remembered across pages
- [ ] Badminton video plays (muted) and the four jump buttons seek to 0:00, 0:09, 0:14 and 1:18
- [ ] Booking → pick a date and time and check the peak/off-peak note and total update. Pick Badminton and check −25%
- [ ] Booking → "Another ground" → map appears, suggestions show while typing, pin drags, "Use my location" works
- [ ] Booking submit opens WhatsApp to +91 92058 98007 with all details
- [ ] School/venue form: add/remove dates, submit opens WhatsApp with every date
- [ ] Contact form opens WhatsApp with the topic and message
- [ ] Once the sheet URL is in: each of the three forms adds a row to the right tab of "SportsAlgo — Website Bookings" with Status = New, and an alert email arrives
- [ ] /services, /book, /faq etc. open directly (no 404) — handled by `vercel.json`
- [ ] Check on a phone (iPhone and Android): the ☰ menu opens and closes, the green WhatsApp button stays bottom-right on Home, the booking total bar shows at the bottom of Book and hides when you reach "Send booking request", date/time pickers open, nothing scrolls sideways

**Phone layout notes.** Under 900px wide the pill nav is replaced by a ☰ menu (`<details class="sa-menu">` in `Nav.dc.html`; `support.js` closes it on an outside tap). Under 640px each page's second `<style>` block (marked `---- phones ----`) tightens section padding by matching the inline `padding:` values. If you change a section's padding in the markup, update the matching line there too. Inputs are forced to 16px on phones so iOS doesn't zoom when a field is tapped.

## 7. Editing and rebuilding

Edit files in `source/`, then from this folder run:

```
python3 tools/build.py
```

This rewrites the pages in `site/` (each page carries its own source, so the site works without a server and opens by double-click). New images or videos go in `site/_blob/`. Reference them in source as `/_blob/<name-without-extension>`; for anything other than `.png`, add the extension to `BLOB_EXT` in `site/support.js`.

Known limitation: on the booking page the map is re-created whenever the form re-renders, for example when changing hours. It keeps the pin, and with OpenStreetMap this costs nothing. A React port removes it.

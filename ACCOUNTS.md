# SportsAlgo website v4: accounts, phone login, payments and videos

This adds to the v3 site (everything in HANDOVER.md still applies). Read this first if you are deploying v4.

## What changes for visitors

1. **Booking needs an account.** In "Your details" (and "Your organisation" on the school/venue form), a visitor who isn't logged in sees **Create an account** and **I have an account · Log in**. Creating an account asks for name, email and mobile, then a 6-digit code (SMS or WhatsApp). Logging in asks for the mobile and the code. Once logged in, the form shows "Booking as …" with the verified number, and name, phone and email come from the account. If someone presses "Send booking request" before logging in, the same box opens and the booking goes through as soon as they've verified. The booking is saved and **emailed to SportsAlgo and to the customer**. WhatsApp is an optional "Also WhatsApp us" button.
2. **My account** (`/account`): log in with phone + code. Shows every booking with its status, a **Pay** button when something is due (Razorpay: UPI, cards, net banking), receipts, and the customer's videos.
3. **Videos.** A team's own match video unlocks only when the booking is **paid in full**. Until then they see the 1-minute teaser (if one was added) and a "Pay balance" button.
4. **Access codes.** For leagues, venues and schools: SportsAlgo creates an event, adds its videos and makes a code (e.g. `GPL-26-7K2Q`). Anyone with the code enters it under My account → Videos and gets that event's videos. Each video can be free or paid (e.g. ₹199). Paid videos show a 1-minute preview and an "Unlock for ₹199" button.
5. **Contact form** emails SportsAlgo first (WhatsApp stays as a secondary button).
6. **Ground = Google Maps.** The fixed list of grounds is gone. "04 · Ground (Google Maps)" has a Google Places search box, a map (tap or drag the pin), "Use my location", a selected-ground card with "Clear pin" and "Get directions". The pin goes into the booking and the admin portal as a Google Maps link. Without a key it falls back to typing the ground name.
7. **Admin app on the home screen.** Customers just use the website. Only the admin portal can be added to a phone's home screen, where it opens full-screen as **SA Admin** with the red ADMIN icon. On iPhone: Safari → Share → Add to Home Screen. On Android: Chrome → ⋮ → Install app. The admin home page shows a small "Put the admin portal on your home screen" card until it's done or dismissed.

## What changes for SportsAlgo: the admin portal (`/admin`)

Only accounts with `is_admin` ticked can open it.

| Step | In the portal | What the customer gets |
|---|---|---|
| New request arrives | Shows under **New requests**. Email arrives in the bookings inbox | "Request received" email |
| Coordinator is free | Open the booking → set the total (and advance, default 50%) → **Confirm + email payment link** (for schools/venues: **Send quote**) | Email with the amount and a Pay button |
| They pay the advance | Status moves to **Booked** by itself | Receipt email |
| Match played | Add the edited YouTube link (and teaser) → **Mark as played** | "Pay the balance to unlock your video" email |
| They pay the balance | Status moves to **Paid in full** by itself | Receipt + "Your video is ready" email |
| Paid by UPI/cash outside the site | **Record a payment** | Receipt email, booking moves on |
| Leagues and events | **Events & codes** → new event → add videos (free or priced) → make a code → send the code to the organiser | They enter the code in My account |

Also there: payment reminders, cancellation (with an email to the customer), internal notes, all payments, contact-form messages.

On a phone the admin portal works like an app: its own header, a tab bar at the bottom (Home, Bookings, Events, Money, Inbox) with a red badge for new requests, and cards instead of tables. It checks for new requests every 45 seconds while open and pops up "New booking request just came in"; the browser tab title shows the count too. The emails to the bookings inbox still arrive as well.

**Try it now without any accounts:** open any page with `?demo=1` at the end, e.g. `/Book.dc.html?demo=1`, then `/account` and `/admin`. Sample data, any 6 digits work as the code, nothing is charged, nothing is emailed. `?demo=0` switches demo off again.

---

## A. Switching it on (Ruturaj)

Until step A1 is done the site keeps working exactly like v3 (WhatsApp + Google Sheet). You can deploy v4 first and switch accounts on later.

### A1. Supabase (accounts + database), about 15 minutes
1. supabase.com → New project. Region: **Mumbai (ap-south-1)**. Save the database password somewhere safe.
2. SQL Editor → paste all of `supabase/schema.sql` → Run.
3. Authentication → Sign In / Providers → **Phone** → enable. Choose an SMS provider:
   - **Twilio Verify** (simplest; it can also send the code on WhatsApp). Create a Verify service in Twilio and paste the Account SID, Auth Token and Verify Service SID.
   - Or MessageBird / Vonage / Textlocal.
   - Indian SMS needs DLT registration of the sender and the message template. Twilio Verify and most providers handle this for OTPs, but check with the provider before going live.
   - If you pick WhatsApp delivery, set `OTP_CHANNEL: 'whatsapp'` in `site/site-config.js`.
4. Authentication → Rate limits: keep the defaults (they stop SMS abuse).
5. Project Settings → API: copy **Project URL** and the **anon public** key into `site/site-config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Copy the **service_role** key for Vercel (A5). **Never** put the service_role key in any file in `site/`.
6. After Sanidhya and Piyush have each logged in once on the live site: Table Editor → `profiles` → tick `is_admin` on their rows.

### A2. Resend (emails from booking@sportsalgo.in), about 10 minutes + DNS time
1. resend.com → Domains → Add `sportsalgo.in`. It shows 3–4 DNS records (SPF/DKIM). Add them at the domain registrar. Wait until Resend shows **Verified**.
2. API Keys → create one (Sending access) → Vercel env `RESEND_API_KEY`.
3. Emails are sent from `SportsAlgo Bookings <booking@sportsalgo.in>`. Replies go to `sportsalgo.in@gmail.com`. Change with `EMAIL_FROM` / `EMAIL_REPLY_TO`.
4. All templates are in `site/api/_lib/emails.js`. Previews of every email are in `emails/preview/` (open the .html files). After editing, run `node emails/render-previews.js` to refresh them.

### A3. Razorpay (payments)
1. Razorpay account for Tattva Technologies with KYC done. Razorpay asks for **Terms, Privacy, Refund/Cancellation and Contact** pages on the website before activation, so those footer links must point to real pages.
2. Start in **Test mode**: Settings → API Keys → generate → `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.
3. Settings → Webhooks → Add: URL `https://sportsalgo.in/api/razorpay-webhook`, events **order.paid** and **payment.failed**, set a secret → `RAZORPAY_WEBHOOK_SECRET`.
4. Go live = repeat 2–3 in Live mode and swap the three values in Vercel.

Amounts are always calculated on the server. The browser can't change what someone pays. Each payment is recorded once, even if both the browser and the webhook report it.

### A4. Bunny Stream (only needed for paid videos)
YouTube can't truly lock a video: anyone with an unlisted link can share it. That's fine for a team's own match. For videos people pay for, host the full match on Bunny Stream:
1. bunny.net → Stream → Add video library → upload the full match.
2. Library → Security → enable **Embed view token authentication**. Copy the **Token authentication key** → `BUNNY_TOKEN_KEY`, and the **Library ID** → `BUNNY_LIBRARY_ID`.
3. In the admin portal choose "Bunny Stream", paste the video's ID (from Bunny), and paste the 1-minute teaser as a YouTube link.

Links to Bunny videos expire after 4 hours and only work on sportsalgo.in.

### A4b. Google Maps (ground search)
The live site already has a key. In `site/site-config.js` set `GOOGLE_MAPS_API_KEY` (and optionally `GOOGLE_MAPS_MAP_ID` for the newer pin style). In Google Cloud the key needs **Maps JavaScript API**, **Places API (New)** and **Geocoding API**, restricted to `sportsalgo.in/*` and the Vercel domain. `maps.js` uses the same element IDs as the version already live (`sa-places-search-box`, `sa-map-picker`, `sa-selected-place-card`, …), so either maps.js works with the v4 booking page.

### A5. Vercel settings
Project root = the `site/` folder (it now has `package.json` and an `api/` folder; Vercel installs and runs them automatically). Settings → Environment Variables:

| Name | Value |
|---|---|
| `SITE_URL` | `https://sportsalgo.in` |
| `SUPABASE_URL` | from A1 |
| `SUPABASE_SERVICE_ROLE_KEY` | from A1 (secret) |
| `RESEND_API_KEY` | from A2 (secret) |
| `EMAIL_FROM` | `SportsAlgo Bookings <booking@sportsalgo.in>` |
| `EMAIL_REPLY_TO` | `sportsalgo.in@gmail.com` |
| `ADMIN_EMAILS` | inboxes that get new-booking alerts, comma-separated |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | from A3 (secrets) |
| `BUNNY_LIBRARY_ID` / `BUNNY_TOKEN_KEY` | from A4 (only for paid videos) |
| `WHATSAPP_NUMBER` | `919205898007` (used in email footers) |

Redeploy after changing them.

### A6. Test run (in Razorpay test mode)
- [ ] Book a match with your own phone → code arrives → "Request received" emails reach you and the bookings inbox
- [ ] /admin → confirm with a total → customer email has a Pay button → pay with Razorpay test card/UPI → status **Booked**, receipt email
- [ ] Add a YouTube link → Mark as played → "pay the balance" email → pay → **Paid in full**, "video ready" email, video plays in /account
- [ ] Events & codes → new event → add a free and a ₹1 paid video → make a code → log in with a second phone → enter code → free video plays, paid one shows preview → pay → unlocks
- [ ] Contact form → message arrives by email and shows in /admin → Messages
- [ ] Turn off one of the env vars and check the site still loads (it should show a clear message, not crash)

---

## B. Files

```
site/account.js            log in / create account dialog, booking/payment calls, demo mode (runs in the browser)
site/maps.js               Google Maps ground search for the booking page
site/admin.webmanifest     home-screen app for admins (opens the admin portal)
site/sw.js                 service worker for the admin app only (scope /Admin); always fetches fresh data, /api never cached
site/icons/                admin app icons, favicon and bookmark icon
site/vendor/supabase.js    Supabase client (bundled, no CDN)
site/api/                  server functions (Vercel): bookings, me, videos, redeem, pay, pay-verify,
                           razorpay-webhook, contact, admin
site/api/_lib/core.js      shared server code (auth, Razorpay, Resend, Bunny, payment rules)
site/api/_lib/emails.js    all 16 email templates
site/email/                logo images used in emails
site/package.json          one dependency: @supabase/supabase-js
source/Account|Watch|Admin.dc.html   the new pages
supabase/schema.sql        database tables + access rules (run once)
emails/preview/            every email rendered with sample data
tests/lifecycle.test.js    39-step end-to-end test of the API against a real Postgres (see the file header)
patches/                   exact changes to Book, Contact, Nav and site-config.js since v3
```

## C. Merging with the version already live

The live site has changes made after v3 (Google Maps ground search, the community block in the footer, `social-config.js`). To merge:
1. Copy in everything **new** from the list in B. These files don't exist in your version.
2. Apply `patches/Nav.dc.html.patch`, `patches/Contact.dc.html.patch` and `patches/site-config.js.patch`. They are small.
3. `patches/Book.dc.html.patch` changes four things. If it doesn't apply cleanly to your Book page, make them by hand:
   - **Intro line**: `{{introText}}` (needs an account when accounts are on).
   - **Account box** in section 05 and in the school/venue form: `acctOut` (Create an account / Log in buttons) and `acctIn` ("Booking as …"). Name, phone and email fields only show when accounts are off (`acctOff`); when on, they come from the account (`st.acct`).
   - **`submit` / `submitOrg`**: when `window.SA.enabled` is true, call `window.SA.book({...})` (field list in the patch) and show the new "Request received" screen. Otherwise keep the old WhatsApp path. Pass your Google Maps place as `place: {name, address, lat, lng}` and `ground`.
   - **Confirmation screens**: the `viaAccount` / `viaWa` blocks.
   - **Submit buttons**: `{{sendLabel}}`, `{{quoteLabel}}`, `disabled="{{sending}}"`, and the `{{err}}` line.
4. `support.js`: replace yours with the v4 file (diff in `patches/support.js.patch`). It keeps the Google map alive when the booking page re-renders, so the map loads once, not on every tap, and adds `SA_H` / `SA_SETH` / `SA_NAV` / `SA_RELOAD`, which the Account, Watch and Admin pages use for their `#` links. The in-page navigation part only switches on with `SPA: true` in site-config.js (used for the claude.ai preview); leave it off on the live site.
5. **Home-page match footage**: apply `patches/Main.dc.html.patch` (three placeholder lines: one behind the first screen, two between sections), copy in `site/reel.js` and the `site/reel/` folder, add the `REEL` and `YOUTUBE_CHANNEL` settings from the v4 `site-config.js`, and load `reel.js` on the home page (`tools/build.py` does this). Details in HANDOVER.md.
6. Add the account pages to your build (see `tools/build.py`: `PAGES`, `ACCOUNT_PAGES`, `PRIVATE`). Pages that use accounts load `vendor/supabase.js` and `account.js` after `site-config.js`.
7. `python3 tools/build.py` (it also adds the admin app's manifest and icon tags to the admin page), then deploy.

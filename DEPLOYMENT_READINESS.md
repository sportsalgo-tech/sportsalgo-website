# SportsAlgo: Deployment Readiness Report (sportsalgo.in)

> An honest assessment of whether this codebase is ready to run publicly on **sportsalgo.in**. Based on reading the full code and running every automated check on **31 Dec 2026**, branch `feature/final-production-validation` (identical in content to `main`).

---

## 1. Verdict

**Yes, the codebase is in good shape to host on sportsalgo.in.** Every part except online payment is built, connected and tested: the public site, accounts, booking, admin tools, videos, live streams, emails and push. Online payment is coded and tested, but Razorpay isn't switched on yet.

| Area | Status |
|---|---|
| Public website (all 17 pages incl. legal pages) | ✅ Ready |
| Sign-in (Google, email + password, email code, reset) | ✅ Ready (depends on Supabase + Resend SMTP settings, which you've done) |
| Booking requests (team + event) | ✅ Ready |
| Admin PWA (dashboard, bookings, quotes, videos, live, pricing, email templates, push) | ✅ Ready |
| Full admin portal `/admin-v4` (record payment, mark played, events/codes) | ✅ Ready |
| Emails (11 transactional + login emails) | ✅ Ready (Resend verified) |
| Video delivery + access control | ✅ Ready |
| Live streaming | ✅ Ready |
| **Online payments (Razorpay)** | 🟡 **Code complete and tested; needs keys, webhook and KYC.** See [razorpay.md](razorpay.md). Until then customers are told to pay via WhatsApp, and admins record payments in `/admin-v4` |

**Overall readiness: ~90%.** The remaining ~10% is configuration (Razorpay) plus a few operational gaps listed below. None of them stop you going live.

---

## 2. What I actually ran (evidence)

| Check | Command | Result |
|---|---|---|
| TypeScript compile | `npx tsc --noEmit` | ✅ No errors |
| Lint (0-warning policy) | `npm run lint` | ✅ Clean |
| Unit tests | `npx vitest run` | ✅ **38 / 38** passed (10 files) |
| Database lifecycle (real SQL on in-memory Postgres) | `npm run test:db` | ✅ **45 / 45** checks passed: bookings, quotes, payments, overpayment race, codes, privacy, Google identity |
| Customer portal, video and live DB tests | `node tests/db/v4_portal_live.test.js` | ✅ All passed |
| Admin push and outbox DB tests | `node tests/db/admin_push.test.js` | ✅ All passed (the "410 Gone" log line is an expected part of the test) |
| Fresh-database install of `supabase/updated_schema.sql` | PGlite | ❌ **Fails**: see issue #1 below |
| Git state | `git status`, compare with `origin/main` | ✅ Clean; branch content = `main` |

Not run (needs your real accounts): live Razorpay webhook delivery on Vercel, real email delivery, real push to a phone. These are in the go-live checklist (§6).

---

## 3. Strengths (why it's reliable)

1. **Money is safe by design.** The server calculates every amount. Payments are re-checked with Razorpay before being accepted. A database trigger makes overpayment and invalid status jumps impossible even if two payments race. This is covered by tests.
2. **Data is locked down.** Row-Level Security is on for all 18 tables, and the browser has zero direct database rights. Every API call is verified against Supabase Auth.
3. **Failures degrade gracefully.** Missing Razorpay keys show a WhatsApp message. Missing email keys skip emails. A pricing table failure falls back to default prices. A map key failure still lets people type a ground. None of these crash the site.
4. **Duplicate protection everywhere:** booking `requestId`, unique payment IDs, idempotent `markPaid`, idempotent code redemption, push outbox with leases.
5. **Fits Vercel Hobby:** 6 functions (limit 12), static pages on the CDN.
6. **Good test coverage of the risky parts:** money, permissions, concurrency.

---

## 4. Issues found (ranked)

### 🔴 Must know before go-live

| # | Issue | Impact | What to do |
|---|---|---|---|
| 1 | `supabase/updated_schema.sql` fails on an **empty** database: it grants rights on `email_templates` (line ~673) **before** creating that table (line ~689). Error: `relation "public.email_templates" does not exist` | Only matters if you set up a **new** Supabase project from this file. Your current hosted database is unaffected (it was built from migrations) | For a fresh project, run `schema.sql` + the files in `migrations/` in date order instead, or move the `email_templates` table block above the grants. **Do confirm** the two newest migrations (`202612310001_email_templates.sql`, `202612310002_pricing_settings.sql`) were run on your hosted DB. If not, Pricing and Email Templates in the Admin PWA will fail |
| 2 | **Razorpay webhook raw body on Vercel is untested.** `api/razorpay-webhook.js` uses `export const config = { api: { bodyParser: false } }` (a Next.js convention) and `readRaw()` touches `req.body` first. If Vercel hands over an already-parsed body, the signature check fails with **400** | The browser confirmation (`/api/pay-verify`) still confirms payments, so customers are fine. But the "customer closed the tab" backup path would not work | Test in Razorpay **Test mode** (Webhooks → deliveries should show **200**). If they show 400 `bad_signature`, this needs a small code fix (I can do it) |
| 3 | **Razorpay not configured.** | No online payments yet | Follow [razorpay.md](razorpay.md) |

### 🟡 Operational gaps (OK to launch, but know them)

| # | Issue | Impact | Suggestion |
|---|---|---|---|
| 4 | **Refunds aren't synced.** A refund done in the Razorpay dashboard isn't recorded on the site | Booking still shows as paid | After refunding, cancel or adjust the booking in `/admin-v4`. Later: handle the `refund.processed` webhook |
| 5 | **Two payments racing on one booking** (two tabs): the second is refused by the DB ("requires reconciliation"), but Razorpay has already captured the money. The webhook then retries and fails repeatedly | Customer charged twice; Razorpay keeps retrying the webhook and emails you failure alerts | Refund the duplicate in Razorpay. Rare, but worth knowing |
| 6 | **Emails have no retry.** One failed send isn't repeated | Customer may miss a mail | Resend is reliable; check the Resend logs if a customer says they got nothing |
| 7 | **Push retries need a trigger.** No cron in `vercel.json`, so failed pushes retry only on the next booking | An admin might miss one push | Email to `ADMIN_EMAILS` covers this. Optional: a free external cron calling `POST /api/admin/push/dispatch` with `PUSH_DISPATCH_SECRET` |
| 8 | **Admin work is split** between the Admin PWA and `/admin-v4` (record payment, mark played, remind, cancel paid bookings, events/codes are only in `/admin-v4`) | Training / convenience | Tell admins: "quotes and follow-ups in the app; money and match status in /admin-v4" |
| 9 | **Admin allowlist is hard-coded** in two places (`core.js` defaults and the SQL trigger). Removing an email doesn't revoke `is_admin` | Off-boarding an admin needs a DB edit | Set `ADMIN_ALLOWED_EMAILS` in Vercel; to remove someone, also set `profiles.is_admin = false` |
| 10 | **Fallback sender is `booking@sportsalgo.in`** (singular) in code | If `EMAIL_FROM` isn't set in Vercel, mail is sent from an address you may not have verified | Make sure `EMAIL_FROM=SportsAlgo Bookings <bookings@sportsalgo.in>` is set in Vercel (Production + Preview) |
| 11 | **Preview deploys share the production database** unless configured otherwise | Test bookings on preview URLs appear in real data | Use test Razorpay keys for Preview; optionally a separate Supabase project |
| 12 | **YouTube-hosted paid videos can be re-shared** once unlocked (the watch URL is given to the customer) | Content leakage | Use Bunny Stream (signed, 4-hour links) for paid content |
| 13 | **No clash detection** for same ground/time bookings | Manual check needed | Coordinator confirms before quoting (current process) |
| 14 | Contact form has a honeypot but **no rate limit** | Possible spam | Watch the Enquiries list; add a limit later if needed |

### ⚪ Housekeeping (no user impact)

- `ACCOUNTS.md` is out of date (it mentions Twilio/SMS OTP, `SUPABASE_SERVICE_ROLE_KEY`, folders that no longer exist). Use `workflow.md` and this report instead.
- `.env.example` lists `SUPABASE_JWKS_URL` (unused) and doesn't list `ADMIN_ALLOWED_EMAILS`.
- Legacy files not used by the site: `admin/Code.gs`, `admin/Code.v1.backup.gs`, `site/vercel.json`, `SportsAlgo_Pages_Live_and_About/`.

---

## 5. "Will it work smoothly?": load and stability view

| Question | Answer |
|---|---|
| Can it handle normal traffic? | Yes. Pages are static on Vercel's CDN; APIs are short functions. Typical grassroots-sports traffic is far below the limits |
| Admin app staying in sync? | Refreshes every 90 s in the background + after every change; shows last-sync time and offline state |
| Earlier "loading / sync" problems? | The code now uses parallel queries, paged fetches (500 rows/page), a 15 s profile cache, 30 s pricing cache and 60 s template cache, and a 12 s request timeout with clear errors. Admin edits use optimistic locking. Nothing I saw points to sync issues coming back |
| What will break first under heavy use? | Resend's plan limit (free plan = 100 emails/day, shared with login codes) and Supabase free-tier limits. **Recommendation: Resend Pro** once live |
| Single points of failure | Supabase (all data + auth) and Vercel. Both are managed services with high uptime |

---

## 6. Go-live checklist for sportsalgo.in

### A. Domain
- [ ] In Vercel → Project → Domains, add `sportsalgo.in` and `www.sportsalgo.in`; choose one as primary (the other redirects).
- [ ] Add the DNS records Vercel shows (A record `76.76.21.21` for the apex and a CNAME for `www`, or as instructed) at your registrar. **Keep the Resend DKIM/SPF/DMARC records.**
- [ ] Wait for Vercel to show "Valid configuration" and HTTPS issued.

### B. Vercel environment variables (Production)
- [ ] `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- [ ] `SITE_URL=https://sportsalgo.in` (or the www version, whichever is primary)
- [ ] `WHATSAPP_NUMBER`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`
- [ ] `RESEND_API_KEY`, `EMAIL_FROM=SportsAlgo Bookings <bookings@sportsalgo.in>`, `EMAIL_REPLY_TO`, `ADMIN_EMAILS`
- [ ] `ADMIN_ALLOWED_EMAILS` (optional but recommended)
- [ ] `PUSH_NOTIFICATIONS_ENABLED=true`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:…`
- [ ] `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY` (only if using Bunny)
- [ ] Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (see razorpay.md)
- [ ] **Redeploy** after changing any variable (public keys are baked in at build time).

### C. Supabase dashboard
- [ ] Auth → URL Configuration: **Site URL** = `https://sportsalgo.in`; **Redirect URLs** include `https://sportsalgo.in/auth/callback`, `https://www.sportsalgo.in/auth/callback`, `https://sportsalgo.in/login*` (and preview URLs if used).
- [ ] Auth → Providers: Google enabled (with production OAuth client); Email enabled.
- [ ] Google Cloud OAuth client: authorised redirect URI = `https://<project>.supabase.co/auth/v1/callback`; consent screen published.
- [ ] Auth → SMTP: Resend (done). Email OTP length = 6. Raise the auth email rate limit.
- [ ] SQL editor: confirm the tables `pricing_settings` and `email_templates` exist (run the two 2026-12-31 migrations if not).
- [ ] Google Maps key: restrict to HTTP referrers `https://sportsalgo.in/*` and `https://www.sportsalgo.in/*`.

### D. Smoke test on the live domain (15 minutes)
- [ ] Home loads, prices appear, theme toggle works, video plays.
- [ ] Sign up with a new email → code/confirmation email arrives → finish profile.
- [ ] Sign in with Google.
- [ ] Submit a team booking → "Received!" + 2 emails + admin push.
- [ ] Admin PWA on phone: install, sign in, see the booking, enable push, send test push.
- [ ] Quote it → customer gets the "confirmed" email; `/account` shows **Pay advance**.
- [ ] Contact form → admin email + appears in Enquiries.
- [ ] `/admin-v4` → Record payment (₹ test amount on a test booking) → booking moves to Advance paid → receipt email. Then cancel the test booking.
- [ ] After Razorpay is live: follow the payment test in razorpay.md.

---

## 7. Bottom line

The SportsAlgo website is **a well-structured, secure, tested system that's fit to host on sportsalgo.in now**. Launch with "pay via WhatsApp / admin records payment", switch on Razorpay once KYC clears, and fix the two technical items (schema-file ordering, and webhook verification in test mode) along the way.

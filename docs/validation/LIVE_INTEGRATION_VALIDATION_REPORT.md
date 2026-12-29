# Live Integration Validation Report

**Date:** 2026-12-28  
**Branch:** `feature/final-production-validation`  
**Hosted Vercel URL Probed:** `https://sportsalgo-website-site.vercel.app` (currently serving the prior `main` deployment; `feature/final-production-validation` is not yet deployed to Vercel Preview because `vercel` CLI is not installed locally)  
**Hosted Supabase Project:** `https://glfnkkktxheouiazyvtk.supabase.co`  

---

## 1. Hosted Supabase Security & Auth Results
- **Auth Providers (`GET /auth/v1/settings`):** Confirmed `google: true`, `email: true`, `phone: false`, `facebook: false`, `disable_signup: false`, `mailer_autoconfirm: false`.
- **Anonymous RLS / Grant Enforcement (`SUPABASE_PUBLISHABLE_KEY`):** Direct `SELECT *` against all 13 `public` tables (`profiles`, `bookings`, `payments`, `events`, `access_codes`, `event_members`, `videos`, `video_purchases`, `messages`, `video_entitlements`, `live_streams`, `live_notifications`, `admin_audit_logs`) returned `42501: permission denied`.
- **Service-Role Schema Probe:** Confirmed `profiles` (1 row), `bookings`, `videos`, `video_entitlements`, `live_streams`, and `live_notifications` all exist with V4 columns.

## 2. Hosted Vercel Deployment Performance (`https://sportsalgo-website-site.vercel.app`)
Measured with Playwright (Edge Headless, `1440x900`, Service Workers blocked):

| Route | Mode | TTFB | DCL | Load | LCP | CLS | Requests | Failed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/Main.dc.html` | Cold | 9 ms | 1655 ms | 3050 ms | 1840 ms | 0.0204 | 38 | 0 |
| `/Main.dc.html` | Warm | 8 ms | 107 ms | 357 ms | 268 ms | 0.0204 | 38 | 0 |
| `/Services.dc.html` | Cold | 6 ms | 314 ms | 447 ms | 440 ms | 0.0672 | 12 | 0 |
| `/Login.dc.html` | Cold | 8 ms | 324 ms | 574 ms | 456 ms | 0.0014 | 11 | 0 |
| `/Live.dc.html` | Cold | 8 ms | 315 ms | 375 ms | 368 ms | 0.0231 | 11 | 0 |
| `/admin/` | Cold | 8 ms | 586 ms | 587 ms | 768 ms | 0.0003 | 13 | 0 |
| `/admin/` | Warm | 11 ms | 105 ms | 106 ms | 164 ms | 0.0006 | 13 | 0 |

- **Hosted API Probes:** `/api/me` → `401` (865 ms), `/api/admin/health` → `401` (716 ms), `/api/live` → `200` (1202 ms).

## 3. Code Fix Applied During Live Audit
- **Auth Cache Race Condition (`site/account.js`):** Added a `_meGen` generation counter to `clearMeCache()` and `fetchMe()` so an in-flight `GET /api/me` request that resolves *after* `logout()`, `POST /api/me`, or `onAuthStateChange` cannot repopulate `_meCache` with stale user data.

## 4. Remaining Blockers & Owner Actions
1. **Preview Deployment:** Deploy `feature/final-production-validation` to Vercel Preview (requires Vercel Dashboard / Git integration) and verify `ADMIN_ALLOWED_EMAILS`, `RAZORPAY_*`, `RESEND_API_KEY`, and `BUNNY_*` env vars.
2. **Supabase Redirect URLs:** Add `http://localhost:3000/auth/callback`, `http://localhost:3000/login?mode=reset`, and your Vercel Preview `/auth/callback` & `/login?mode=reset` URLs in Supabase Dashboard.
3. **Resend DNS (`sportsalgo.in`):** Complete SPF/DKIM/DMARC verification in Resend and configure Supabase Custom SMTP (`smtp.resend.com:465`, sender `admin@sportsalgo.in`).
4. **Architectural Note on Video Privacy:** Unlisted YouTube URLs remain shareable outside SportsAlgo once retrieved by an authorized customer; use Bunny Stream (`BUNNY_LIBRARY_ID` + `BUNNY_TOKEN_KEY`) for expiring signed playback.

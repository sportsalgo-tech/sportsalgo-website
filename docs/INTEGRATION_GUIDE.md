> Historical setup only. Follow docs/SUPABASE_INTEGRATION.md at the repository root. Do not enable legacy writes.

# SportsAlgo — Unified Architecture & Deployment Guide

## 1. Repository & Runtime Architecture

SportsAlgo deploys as **one unified Vercel application** (`vercel.json`) backed by one Google Sheet and one Google Apps Script Web App (`admin/Code.gs`):

| Surface | URL Prefix | Build Output | Authentication |
| :--- | :--- | :--- | :--- |
| Public Customer Site | `/`, `/home`, `/services`, `/process`, `/about`, `/faq`, `/contact`, `/book` | `site/*.html` (built by `tools/build.py`) | None (public) |
| Private Admin PWA | `/admin/`, `/admin/login`, `/admin/bookings`, `/admin/calendar`, `/admin/events`, `/admin/enquiries`, `/admin/payments`, `/admin/settings` | `site/admin/` (built by Vite with `base: '/admin/'`) | Firebase Google Sign-In + Admin Allowlist |
| Admin Serverless API | `/api/admin/health`, `/api/admin/auth/verify`, `/api/admin/snapshot`, `/api/admin/dashboard`, `/api/admin/bookings`, `/api/admin/events`, `/api/admin/enquiries` | `api/admin/*.ts` (Vercel Node Serverless Functions) | Bearer Firebase ID Token (verified via `firebase-admin` with `checkRevoked=true`) |
| Google Apps Script | `APPS_SCRIPT_ADMIN_URL` / `BOOKINGS_SHEET_URL` (`/exec`) | `admin/Code.gs` | Public form payloads (`booking`, `event`, `enquiry`) OR HMAC-SHA256 signed Admin envelopes (`admin_*`) |

### Security Model
1. **No Service Account Credentials for Google Sheets**: Google Sheets API v4 / `googleapis` has been removed completely. All administrative spreadsheet reads and writes run through signed POST envelopes to `admin/Code.gs`.
2. **Firebase Auth (`sportsalgo-pwa`)**: Used exclusively to sign in authorized SportsAlgo administrators (`ADMIN_ALLOWED_EMAILS`, verified email match without pre-registered UID restrictions). Every `/api/admin/*` route (except `/api/admin/health`) calls `requireAdmin()` in `server/auth/firebaseAdmin.ts`.
3. **HMAC-SHA256 & Replay Protection**: Every request from `server/integrations/appsScriptClient.ts` signs `v1:${timestamp}:${nonce}:${action}:${serializedPayload}` using `APPS_SCRIPT_ADMIN_SECRET`. `admin/Code.gs` verifies signature in constant time, enforces a 300-second window, records used nonces in `SA_ADMIN_REPLAY_CACHE_V1`, and serializes every read/write under `LockService.getScriptLock()`.
4. **PWA Isolation**:
   - `admin-public/manifest.webmanifest` uses `id: "/admin/"`, `start_url: "/admin/"`, `scope: "/admin/"`.
   - `admin-public/sw.js` only registers on `/admin/sw.js` with scope `/admin/`, caches static `/admin/` assets only, and never intercepts `/`, `/api/*`, or `/__auth/*`.
   - `vercel.json` sends `Cache-Control: no-store` on `/api/admin/*` and `/admin/sw.js`, plus `X-Robots-Tag: noindex, nofollow, noarchive` on `/admin/*`.

---

## 2. Vercel Deployment & Firebase Configuration

### Step 1: Configure Vercel Environment Variables
In Vercel **Project Settings -> Environment Variables** (for Production & Preview), set:

| Variable | Purpose |
| :--- | :--- |
| `WHATSAPP_NUMBER` | Public WhatsApp Business number injected into `site/site-config.js` during build |
| `BOOKINGS_SHEET_URL` | Public Apps Script `/exec` URL injected into `site/site-config.js` |
| `APPS_SCRIPT_ADMIN_URL` | Apps Script `/exec` URL used by `/api/admin/*` (same `/exec` deployment as above) |
| `APPS_SCRIPT_ADMIN_SECRET` | Random 32+ byte secret matching `ADMIN_HMAC_SECRET` in Apps Script Script Properties |
| `ENABLE_SHEETS_WRITES` | Keep `"false"` until `admin/Code.gs` is deployed and verified; set `"true"` afterwards |
| `VITE_FIREBASE_API_KEY` | Firebase web config (`sportsalgo-pwa`) |
| `VITE_FIREBASE_AUTH_DOMAIN` | `sportsalgo-pwa.firebaseapp.com` (or custom domain if proxied) |
| `VITE_FIREBASE_PROJECT_ID` | `sportsalgo-pwa` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `sportsalgo-pwa.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `71148126337` |
| `VITE_FIREBASE_APP_ID` | Firebase web app ID |
| `VITE_API_BASE_URL` | `/api/admin` |
| `FIREBASE_PROJECT_ID` | `sportsalgo-pwa` |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service account email |
| `FIREBASE_PRIVATE_KEY` | Firebase Admin private key (escaped `\n` newlines) |
| `ADMIN_ALLOWED_EMAILS` | Comma-separated authorized administrator Gmail addresses (`Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com,bhomeruturaj@gmail.com`); no pre-configured Firebase UID needed (Firebase generates UIDs automatically on first sign-in) |

### Step 2: Configure Firebase Authorized Domains & Mobile Redirects
1. Open **Firebase Console -> Authentication -> Settings -> Authorized domains**.
2. Add your production domain (`sportsalgo.in`, `www.sportsalgo.in`), your Vercel preview/production domain (`*.vercel.app`), and `localhost` for local testing.
3. `vercel.json` proxies `/__/auth/(.*)` cleanly to `https://sportsalgo-pwa.firebaseapp.com/__/auth/$1` so Google Sign-In redirect (`signInWithRedirect` on mobile PWAs) completes within the same origin. Ensure `VITE_FIREBASE_AUTH_DOMAIN` uses `sportsalgo-pwa.firebaseapp.com` (or your custom domain once verified in Firebase Hosting).

### Step 3: Build Settings in Vercel
`vercel.json` configures:
- `buildCommand`: `npm run build`
- `outputDirectory`: `site`
- Public pages remain served from `site/` at `/`, and `/admin/` is built into `site/admin/`.

---

## 3. Mobile PWA Installation Verification
- **Android Chrome**: Open `https://<your-domain>/admin/login`, sign in, and tap **Install App** (or Chrome menu -> **Add to Home screen**). The installed icon opens directly at `/admin/`.
- **iOS Safari**: Open `https://<your-domain>/admin/` in Safari -> Share -> **Add to Home Screen**. Verify it opens standalone into `/admin/` and uses `signInWithRedirect` if popups are restricted.

---

## 4. Safe Rollback
1. Set `ENABLE_SHEETS_WRITES="false"` in Vercel Environment Variables to immediately lock all admin spreadsheet mutations while keeping read sync and public submissions active.
2. To revert Apps Script independently, restore `admin/Code.v1.backup.gs` into Google Apps Script and publish a new deployment version.

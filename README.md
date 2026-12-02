# SportsAlgo — Unified Public Website & Admin PWA

SportsAlgo is a unified full-stack project combining:

1. **Public Customer Website** (`/`, `/home`, `/services`, `/process`, `/about`, `/faq`, `/contact`, `/book`):
   - Static HTML/CSS/JS built from `source/*.dc.html` into `site/` by `tools/build.py`.
   - Sports match coverage & highlights booking calculator, interactive Google Maps & Places API (New) ground picker, WhatsApp booking handover, and Google Apps Script spreadsheet + email notifications.
2. **Private Admin PWA** (`/admin/`, `/admin/login`, `/admin/bookings`, `/admin/calendar`, `/admin/events`, `/admin/enquiries`, `/admin/payments`, `/admin/settings`):
   - React + TypeScript + Tailwind CSS Progressive Web App built into `site/admin/` by Vite (`base: '/admin/'`).
   - Protected by Firebase Google Sign-In + server-side `firebase-admin` token revocation check + verified administrator email allowlist (`ADMIN_ALLOWED_EMAILS`).
   - Installable on desktop and mobile devices with `/admin/manifest.webmanifest` and `/admin/sw.js` strictly scoped to `/admin/`.
3. **Vercel Serverless API & Extended Google Apps Script Backend** (`/api/admin/*` -> `admin/Code.gs`):
   - Zero service-account Google Sheets API credentials required.
   - All admin reads and writes use HMAC-SHA256 signed POST envelopes sent from Vercel serverless functions to the extended Google Apps Script Web App (`admin/Code.gs`), serialized through `LockService.getScriptLock()`.

---

## Quick Start (Local Development)

### 1. Prerequisites
- **Node.js** >= 20 (tested on Node v22)
- **Python 3** (used by `tools/build.py` to compile `source/*.dc.html` -> `site/`)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Ensure root `.env` (public build vars) and `.env.local` (server + Firebase + Apps Script admin secrets) are populated based on `.env.example`.

Key variables in `.env`:
- `WHATSAPP_NUMBER`
- `BOOKINGS_SHEET_URL`
- `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID` *(also supported in `.env.local`)*

Key variables in `.env.local`:
- `VITE_FIREBASE_*` (Firebase web app configuration for `sportsalgo-pwa`)
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (or `FIREBASE_SERVICE_ACCOUNT_PATH` / `FIREBASE_SERVICE_ACCOUNT_JSON`)
- `ADMIN_ALLOWED_EMAILS` (comma-separated verified Google email allowlist; Firebase auto-generates UIDs on first login)
- `APPS_SCRIPT_ADMIN_URL`
- `APPS_SCRIPT_ADMIN_SECRET` (must match `ADMIN_HMAC_SECRET` in Apps Script Script Properties)
- `ENABLE_SHEETS_WRITES="false"` (set to `"true"` only after deploying and verifying `admin/Code.gs`)

### 4. Run Unified Local Dev Server
```bash
npm run dev
```
This builds the public site into `site/` and starts Vite + integrated middleware on `http://localhost:3000`:
- Public website: `http://localhost:3000/` and `http://localhost:3000/book`
- Admin PWA: `http://localhost:3000/admin/`
- API endpoints: `http://localhost:3000/api/admin/health`

---

## Build, Verification & Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Build `site/*.html` + serve public site, `/admin/`, and `/api/admin/*` locally on port 3000 |
| `npm run build:public` | Run `python tools/build.py` to rebuild public pages into `site/` |
| `npm run build` | Build public pages, run `tsc --noEmit`, and build Admin PWA into `site/admin/` |
| `npm test` | Run Vitest unit & Apps Script contract tests |
| `npm run lint` | Run ESLint with `--max-warnings 0` across `src/`, `server/`, `api/` |
| `npm run preview` | Preview built output via Vite |

---

## Documentation

- [Integration Architecture & Vercel Setup](docs/INTEGRATION_GUIDE.md)
- [Google Apps Script Setup & Deployment Runbook](docs/APPS_SCRIPT_DEPLOYMENT.md)
- [Spreadsheet Schema & Apps Script Setup](admin/SETUP.md)
- [Future Automated Customer Confirmation Design](docs/CUSTOMER_CONFIRMATION_DESIGN.md)
- [Original Website Handover Notes](HANDOVER.md)

# SportsAlgo Website V4 & Admin PWA

Full-stack platform for **SportsAlgo** (Tattva Technologies, Delhi NCR) combining:
1. **Public Website & Customer Portal** (`source/*.dc.html` → `site/`) — Marketing pages, match/event booking, Google/Email/OTP authentication, customer profile & booking dashboard, personalized video playback, and live streaming.
2. **Admin PWA Operations Console** (`src/` → `site/admin/`) — React + TypeScript + Vite SPA for bookings, calendar, school/venue events, enquiries, payments, video delivery, and live broadcast management.
3. **Consolidated Vercel Serverless Backend** (`api/` + `server/`) — 6 serverless entry points (within the Vercel Hobby 12-function limit) backed by **Supabase Auth & PostgreSQL** and **Razorpay**.

---

## Prerequisites

- **Node.js 22** (with `npm`)
- **Python 3** (used by `tools/build.py` to compile `source/*.dc.html` into `site/`)
- **Supabase Project** (Auth + PostgreSQL)
- **Microsoft Edge or Google Chrome** (optional, for `npm run test:browser` Playwright checks)

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm ci
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` (keep `.env` and `.env.local` private and uncommitted) and fill in your credentials:
   - **Browser & Server**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SITE_URL`, `WHATSAPP_NUMBER`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`
   - **Server-only** *(never prefix with `VITE_`)*: `SUPABASE_SECRET_KEY`, `ADMIN_ALLOWED_EMAILS`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_EMAILS`, `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY`

3. **Sync the Supabase database**
   - For an empty project, apply `supabase/schema.sql` followed by `supabase/migrations/*.sql` in order.
   - For an existing hosted project, run the idempotent [`supabase/sync_hosted.sql`](supabase/sync_hosted.sql) script in **Supabase Dashboard → SQL Editor**.

4. **Start the integrated development server**
   ```bash
   npm run dev
   ```
   Opens the unified local server at `http://localhost:3000`:
   - Public site & Customer Portal: `http://localhost:3000/` (`/home`, `/services`, `/book`, `/login`, `/account`, `/watch`, `/live`, `/connect`)
   - Admin PWA Console: `http://localhost:3000/admin/`

---

## Running Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Runs `predev` (`python tools/build.py`) and starts Vite dev server on port `3000` with `/api/*` middleware |
| `npm run build` | Full production build (`tools/build-all.mjs`): builds `site/*.dc.html`, runs `tsc --noEmit`, builds `site/admin/`, and verifies zero leaked secrets |
| `npm run build:public` | Compiles `source/*.dc.html` and generates `site/site-config.js` via `python tools/build.py` |
| `npm run build:admin` | Typechecks (`tsc`) and builds the React Admin PWA into `site/admin/` |
| `npm run preview` | Previews the built bundle via Vite on port `3000` |
| `npm run lint` | Runs ESLint across `src`, `server`, and `api` (`--max-warnings 0`) |
| `npm test` | Runs Vitest unit & API consolidation tests (`tests/unit/*.test.{ts,tsx}`) |
| `npm run test:watch` | Runs Vitest in watch mode |
| `npm run test:db` | Runs isolated PGlite database lifecycle tests (`tests/db/lifecycle.test.js`) |
| `node tests/db/v4_portal_live.test.js` | Runs isolated PGlite tests for Customer Portal, Video Delivery, Live Streaming, and Admin allowlist |
| `npm run test:browser` | Runs Playwright browser regression checks across 9 viewports with intercepted OAuth/APIs (use `BROWSER_CHANNEL=chrome` if not using Edge) |

---

## Repository Structure

```text
├── api/                         # 6 Vercel Serverless entry points (Hobby-plan compliant)
│   ├── admin-console.ts         # Dispatches /api/admin/* (health, auth/verify, snapshot, dashboard, bookings, events, enquiries, videos, live)
│   ├── admin.js                 # Legacy V4 /api/admin endpoint
│   ├── customer.js              # Dispatches /api/me, /api/bookings, /api/videos, /api/redeem
│   ├── payments.js              # Dispatches /api/pay, /api/pay-verify
│   ├── public.js                # Dispatches /api/live, /api/contact
│   └── razorpay-webhook.js      # Raw-body Razorpay webhook handler
├── server/
│   ├── admin/                   # TypeScript handlers for Admin PWA endpoints
│   ├── auth/                    # Server-side admin authorization guard
│   ├── http/                    # JSON response & body-parsing helpers
│   ├── integrations/            # Operations & Supabase data adapters
│   ├── services/                # Snapshot & dashboard aggregation
│   ├── validation/              # Zod request schemas
│   └── v4/                      # Core Supabase auth/DB/email/media/payment handlers
├── source/                      # Source DC-templated HTML pages (*.dc.html, callback.html)
├── site/                        # Build output served by Vercel (generated pages, account.js, support.js, admin/)
├── src/                         # React + TypeScript Admin PWA (Pages: Dashboard, Bookings, Video Delivery, Live Streaming, Calendar, Events, Enquiries, Payments, Settings)
├── supabase/
│   ├── schema.sql               # Baseline schema for empty databases
│   ├── sync_hosted.sql          # Single idempotent sync script for hosted Supabase
│   └── migrations/              # Versioned SQL migrations (202612180001..202612210002)
├── tests/
│   ├── unit/                    # Vitest unit & route consolidation tests
│   ├── db/                      # Isolated PGlite PostgreSQL tests
│   └── browser.mjs              # Playwright multi-viewport regression suite
├── tools/
│   ├── build.py                 # Compiles source/*.dc.html -> site/ and generates site-config.js
│   └── build-all.mjs            # Full build orchestrator + client secret isolation check
├── vercel.json                  # Vercel rewrites (API consolidation + SPA routes) & security headers
└── vite.config.ts               # Integrated Vite dev server + Vitest configuration
```

---

## Authentication, Admin Access & Supabase Setup

- **Supported Login Methods** (`/login`):
  1. **Continue with Google** (PKCE OAuth via `/auth/callback`)
  2. **Email & Password** (`signUp`, `signInWithPassword`, password reset via `/login?mode=reset`, and password management in `/account#profile`)
  3. **Email OTP** (passwordless 6-digit code via `signInWithOtp` / `verifyOtp`)
- **Admin Access**: Server-side enforced via `profiles.is_admin = true` and `ADMIN_ALLOWED_EMAILS` in `server/v4/_lib/core.js`.
- **Supabase Dashboard URL Configuration**: Add your local and preview URLs to **Authentication → URL Configuration → Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/login?mode=reset`
  - `https://<your-vercel-preview>/auth/callback`
  - `https://<your-vercel-preview>/login?mode=reset`
- **Resend SMTP & Email Templates**: See [`docs/SUPABASE_AUTH_RESEND.md`](docs/SUPABASE_AUTH_RESEND.md) for SMTP settings (`smtp.resend.com:465`) and branded templates containing `{{ .Token }}`.

---

## Further Documentation

- [`docs/SUPABASE_INTEGRATION.md`](docs/SUPABASE_INTEGRATION.md) — Architecture, rollout, payments, and security model
- [`docs/SUPABASE_AUTH_RESEND.md`](docs/SUPABASE_AUTH_RESEND.md) — Resend SMTP & Supabase authentication email templates
- [`HANDOVER.md`](HANDOVER.md) — Operational handover notes
- [`ACCOUNTS.md`](ACCOUNTS.md) — Account & access reference

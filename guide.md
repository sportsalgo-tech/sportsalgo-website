# SportsAlgo — Complete Vercel Deployment, API Keys & Secrets Guide

This guide covers deploying the unified **SportsAlgo Public Website**, **Admin PWA (`/admin/`)**, **Vercel Serverless API (`/api/admin/*`)**, and **Google Apps Script Backend (`admin/Code.gs`)** cleanly onto Vercel without runtime, build, or authentication errors.

---

## 1. Before Merging to `main`: Crucial Vercel Project Settings

Because the repository now contains both the static public site (`site/`) and the Node/Vite Admin Console (`src/`, `server/`, `api/`), verify these settings in **Vercel Dashboard -> Project Settings** before or immediately after merging into `main`:

| Vercel Setting | Required Value | Why It Matters |
| :--- | :--- | :--- |
| **Root Directory** | **Blank / `.` (Repository Root)** | Previously the static site may have pointed Root Directory to `site/`. It **must** now point to the repository root so Vercel reads root `vercel.json`, `package.json`, `tools/build-all.mjs`, and `api/admin/*.ts`. |
| **Framework Preset** | **Other** (controlled by `vercel.json`) | Prevents Vercel from overriding Vite's `base: '/admin/'` or `tools/build-all.mjs`. |
| **Build Command** | `npm run build` *(configured in `vercel.json`)* | Runs `tools/build.py` (Python 3), `tsc --noEmit`, `vite build`, and the secret-leak verifier. |
| **Output Directory** | `site` *(configured in `vercel.json`)* | Serves public HTML at `/` and built Admin PWA at `/admin/`. |
| **Node.js Version** | **`22.x`** *(recommended; minimum `20.x`)* | Avoid legacy Node 18. Verified locally on Node `v22.19.0`. |
| **Git Branches** | Merge to `main` after **Preview** verification | Test all secrets on a Preview deployment first if desired, keeping writes disabled on Preview. |

---

## 2. Complete Inventory of Environment Variables & Secrets

Add these variables in **Vercel Dashboard -> Project Settings -> Environment Variables**.

> **Important Security Rule:**
> - Variables starting with `VITE_` and `WHATSAPP_NUMBER` / `BOOKINGS_SHEET_URL` are embedded into client-side assets (`site/admin/` or `site/site-config.js`) during `npm run build`.
> - All other variables stay **strictly server-side** inside Vercel Serverless Functions (`api/admin/*.ts`). Never prefix confidential keys (`FIREBASE_PRIVATE_KEY`, `APPS_SCRIPT_ADMIN_SECRET`, `ADMIN_ALLOWED_EMAILS`) with `VITE_`.

### A. Public Website Build Variables (`tools/build.py` -> `site/site-config.js`)

| Variable | Example / Format | Vercel Scope | Notes |
| :--- | :--- | :--- | :--- |
| `WHATSAPP_NUMBER` | `919205898007` | Production, Preview | Digits only (country code + number, no `+`, no spaces). |
| `BOOKINGS_SHEET_URL` | `https://script.google.com/macros/s/<ID>/exec` | Production, Preview | Paste **only the `https://.../exec` URL** — do **not** include `BOOKINGS_SHEET_URL:` or surrounding quotes. |

### B. Admin PWA Frontend Variables (Public Firebase Web Config)

| Variable | Value / Format | Vercel Scope | Notes |
| :--- | :--- | :--- | :--- |
| `VITE_APP_NAME` | `SportsAlgo Admin` | Production, Preview | App display name. |
| `VITE_API_BASE_URL` | `/api/admin` | Production, Preview | Must stay `/api/admin` for same-origin Vercel API calls. |
| `VITE_FIREBASE_API_KEY` | From `.env.local` (`AIzaSy...`) | Production, Preview | Public Firebase Web App API key for `sportsalgo-pwa`. |
| `VITE_FIREBASE_AUTH_DOMAIN` | `sportsalgo-pwa.firebaseapp.com` | Production, Preview | Keep as `sportsalgo-pwa.firebaseapp.com` so Google Sign-In works cleanly across all Vercel domains. |
| `VITE_FIREBASE_PROJECT_ID` | `sportsalgo-pwa` | Production, Preview | Firebase project ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | `sportsalgo-pwa.firebasestorage.app` | Production, Preview | Firebase storage bucket. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `71148126337` | Production, Preview | Firebase sender ID. |
| `VITE_FIREBASE_APP_ID` | From `.env.local` (`1:71148126337:web:...`) | Production, Preview | Firebase Web App ID. |

### C. Confidential Server-Side Variables (`api/admin/*` Serverless Runtime)

| Variable | Exact Format & Value | Vercel Scope | Critical Formatting Rules |
| :--- | :--- | :--- | :--- |
| `FIREBASE_PROJECT_ID` | `sportsalgo-pwa` | Production, Preview | Must match your Firebase Admin SDK project. |
| `FIREBASE_CLIENT_EMAIL` | `firebase-adminsdk-xxxxx@sportsalgo-pwa.iam.gserviceaccount.com` | Production, Preview | Copy exact `client_email` from `.env.local` without quotes. |
| `FIREBASE_PRIVATE_KEY` | `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n` | Production, Preview | **Do not wrap in outer double quotes** when pasting into the Vercel UI. Paste either the exact multi-line PEM or the single-line string with `\n` escapes — `server/auth/firebaseAdmin.ts` automatically normalizes `\\n` -> `\n`. |
| `ADMIN_ALLOWED_EMAILS` | `Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com` | Production, Preview | Comma-separated Gmail allowlist. Case-insensitive, verified-email enforced. **Do not set `ADMIN_ALLOWED_UID`** — Firebase generates each admin's UID automatically on first sign-in. |
| `APPS_SCRIPT_ADMIN_URL` | `https://script.google.com/macros/s/<ID>/exec` | Production, Preview | Same active `/exec` Web App URL as `BOOKINGS_SHEET_URL`. |
| `APPS_SCRIPT_ADMIN_SECRET` | Your 64-character hex HMAC secret | Production, Preview | Must **exactly match** `ADMIN_HMAC_SECRET` saved in Google Apps Script **Script Properties**. Mark as **Sensitive** in Vercel. |
| `ENABLE_SHEETS_WRITES` | `"false"` initially -> `"true"` after read verification | **Production: `false` then `true`** / **Preview: keep `false`** | **Safety Guard:** Keep `false` on Preview branches so preview testing cannot alter live spreadsheet rows. |

> **Note on Copying Values into Vercel UI:**
> When entering values individually in the Vercel Web UI, **do not include surrounding quotes** (`"` or `'`). For example, paste `Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com` cleanly (though backend helpers strip accidental outer quotes as a fallback). Never leave trailing spaces.

---

## 3. Google Apps Script Setup Checklist (`admin/Code.gs`)

Your Vercel Serverless API communicates exclusively with `admin/Code.gs` via HMAC-SHA256 signed POST requests. Before expecting live `/admin/` data on Vercel:

1. Open your live Google Sheet (`SportsAlgo bookings`) -> **Extensions -> Apps Script**.
2. Confirm **Code.gs** in Apps Script matches the upgraded [admin/Code.gs](admin/Code.gs) in this repository (which includes `handleAdminEnvelope_` and `doPost` routing).
3. Open **Project Settings** (gear icon) -> **Script Properties** and verify both properties are set:
   - `ADMIN_HMAC_SECRET` = exact 64-char hex secret matching Vercel `APPS_SCRIPT_ADMIN_SECRET`
   - `SPREADSHEET_ID` = spreadsheet ID from `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
4. Click **Deploy -> Manage deployments**:
   - Edit the existing active Web App deployment (**pencil icon -> Version: New version**).
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - Click **Deploy**. *(Editing the active deployment preserves the `/exec` URL across both the public site and Admin API.)*
5. Visit the `/exec` URL directly in a browser:
   - Expected response: `SportsAlgo booking log is running.`

---

## 4. Firebase Console Configuration (Authorized Domains)

1. Go to **Firebase Console -> `sportsalgo-pwa` -> Authentication -> Settings -> Authorized domains**.
2. Ensure **all** of these domains are listed:
   - `sportsalgo.in`
   - `www.sportsalgo.in`
   - Your production Vercel domain (`<your-project>.vercel.app`)
   - `localhost` (for local development)
3. Ensure **Google** is enabled under **Authentication -> Sign-in method**.
4. Do **not** manually pre-create UIDs or set `ADMIN_ALLOWED_UID`. Both `Sehgal.piyush.91@gmail.com` and `sanidhya494@gmail.com` will automatically receive Firebase UIDs on their first Google Sign-In.

---

## 5. Safe Production Rollout Order (Recommended)

Follow this sequence so zero downtime or accidental sheet edits occur:

1. **Add all environment variables in Vercel** with `ENABLE_SHEETS_WRITES` set to `false` initially.
2. **Merge branch into `main`** to trigger the Vercel Production deployment.
3. **Check Vercel Build Logs** to confirm:
   - `Step 1/3: Building public SportsAlgo website` rebuilt 8 pages + `site/site-config.js`
   - `Step 2/3: Typechecking TypeScript sources` passed
   - `Step 3/3: Building SportsAlgo Admin PWA into site/admin/` succeeded
   - `Verified public site/, Admin PWA site/admin/, and zero client secret leaks.` printed
   - Serverless Functions under `api/admin/*` compiled cleanly.
4. **Verify Public Health Endpoint:**
   Open `https://<your-domain>/api/admin/health` in a browser and confirm:
   ```json
   {
     "success": true,
     "data": {
       "firebaseAdminConfigured": true,
       "appsScriptUrlConfigured": true,
       "appsScriptSecretConfigured": true,
       "appsScriptConfigured": true,
       "writeMode": "disabled",
       "writesEnabled": false
     }
   }
   ```
5. **Verify Public Website Smoke Test:**
   - Open `/`, `/services`, `/book` -> verify dark/light theme, mobile nav, pricing calculator, Leaflet map picker, and WhatsApp links.
6. **Verify Admin PWA Authentication & Read Sync:**
   - Open `https://<your-domain>/admin/` on desktop and mobile.
   - Sign in with `Sehgal.piyush.91@gmail.com` or `sanidhya494@gmail.com`.
   - Confirm dashboard metrics, Bookings, Calendar, Requests, and Enquiries load cleanly from the Google Sheet.
   - Sign in with an unauthorized Google account in an incognito window to verify `/admin/unauthorized` blocks access (`403 Forbidden`).
7. **Enable Live Writes in Production:**
   - Once read sync looks accurate, change `ENABLE_SHEETS_WRITES` from `false` to `true` for **Production only** in Vercel Environment Variables.
   - Trigger a **Redeploy** in Vercel (Environment Variable changes only take effect on a new deployment).
   - Recheck `/api/admin/health` -> confirm `"writeMode": "apps_script"`, `"writesEnabled": true`.
   - Update Status/Notes on one test booking in `/admin/bookings` and confirm the change persists in Google Sheets with the `Map pin` `=HYPERLINK(...)` formula intact.

---

## 6. Quick Troubleshooting Reference

| Symptom / Error | Likely Cause | Fix |
| :--- | :--- | :--- |
| `/admin/` returns 404 or serves old static page | Vercel **Root Directory** is still set to `site` | Clear **Root Directory** in Vercel Project Settings (set to `.`) and redeploy. |
| `/api/admin/health` -> `firebaseAdminConfigured: false` | Missing `ADMIN_ALLOWED_EMAILS` or malformed `FIREBASE_PRIVATE_KEY` | Verify `ADMIN_ALLOWED_EMAILS="Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com"`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` (no surrounding quotes, intact `BEGIN/END PRIVATE KEY`). |
| `/api/admin/health` -> `appsScriptSecretConfigured: false` | `APPS_SCRIPT_ADMIN_SECRET` missing or still has template placeholder | Paste your 64-char hex secret into Vercel and redeploy. |
| `502 INVALID_SIGNATURE` | Vercel `APPS_SCRIPT_ADMIN_SECRET` does not match Apps Script `ADMIN_HMAC_SECRET` | Re-copy identical hex secret into both Vercel and Apps Script **Script Properties**, then redeploy. |
| `502 APPS_SCRIPT_INVALID_RESPONSE` | Live Apps Script deployment is still running old v1 code (returning text/HTML instead of JSON) | Paste upgraded [admin/Code.gs](admin/Code.gs) and publish **New version** under **Deploy -> Manage deployments**. |
| `423 WRITES_DISABLED` when saving status/notes | `ENABLE_SHEETS_WRITES` is `"false"` or changed without redeploying | Set `ENABLE_SHEETS_WRITES` to `true` in Vercel Production Env Vars and trigger a **Redeploy**. |
| Google Sign-In fails (`auth/unauthorized-domain`) | Vercel domain or custom domain missing in Firebase | Add domain (`sportsalgo.in`, `www.sportsalgo.in`, `*.vercel.app`) under Firebase **Authentication -> Settings -> Authorized domains**. |
| `403 FORBIDDEN_ADMIN` for authorized user | Signed in with a different Google profile or email missing from `ADMIN_ALLOWED_EMAILS` | Confirm `ADMIN_ALLOWED_EMAILS` contains both emails comma-separated and no stale `ADMIN_ALLOWED_EMAIL` overrides it incorrectly; redeploy. |
| `500` / `ERR_MODULE_NOT_FOUND` (`@/types` or extensionless `.ts` import) on `/api/admin/*` | Vercel `@vercel/node` failing to resolve `tsconfig.json` `@/` path aliases under `"type": "module"` | Check Vercel Function Logs after a Preview deploy; if triggered, replace `@/types` imports in `server/*.ts` with relative `../../src/types` paths (or compile `api/` with `esbuild`) before merging to `main`. |

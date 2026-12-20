> Historical setup only. Follow docs/SUPABASE_INTEGRATION.md at the repository root. Do not enable legacy writes.

# Setting up the booking log & Admin PWA backend

All booking enquiries, school/venue requests, and general enquiries land in one Google Sheet with four tabs (`Bookings`, `School & venue requests`, `Enquiries`, `Overview`).

The same Apps Script Web App (`admin/Code.gs`) powers both:
- Public submissions from `/book` and `/contact`
- Signed, HMAC-authenticated Admin PWA reads and updates from `/api/admin/*`

**Security guard:** `admin/Code.v1.backup.gs` retains the original script prior to Admin PWA extensions. Do not expose `APPS_SCRIPT_ADMIN_SECRET` (`ADMIN_HMAC_SECRET`) to client-side code.

## Initial Spreadsheet Setup (If Starting Fresh)

1. Open [sheets.google.com](https://sheets.google.com) and create a blank spreadsheet named `SportsAlgo bookings`.
2. Open **Extensions -> Apps Script**, replace the default script with the contents of `admin/Code.gs`, and run `setupSheets()` once (you will grant Google Sheets + MailApp permissions once).
3. In Apps Script **Project Settings -> Script Properties**, set:
   - `ADMIN_HMAC_SECRET`: a cryptographically strong random 32+ byte hex secret matching `APPS_SCRIPT_ADMIN_SECRET` in `.env.local` / Vercel.
   - `SPREADSHEET_ID`: your Google Sheet ID from the browser URL (`/d/<SPREADSHEET_ID>/edit`).
4. Deploy as a **Web app** (`Deploy -> Manage deployments` or `New deployment`):
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` (anonymous HTTP requests can reach `doPost`, where public payloads append `New` rows and admin payloads require a valid HMAC-SHA256 signature + nonce).
5. Copy the `/exec` URL into:
   - `.env` -> `BOOKINGS_SHEET_URL`
   - `.env.local` & Vercel -> `APPS_SCRIPT_ADMIN_URL`

## Updating an Existing Production Deployment

See [docs/APPS_SCRIPT_DEPLOYMENT.md](../docs/APPS_SCRIPT_DEPLOYMENT.md) for the step-by-step live deployment and verification checklist before toggling `ENABLE_SHEETS_WRITES="true"`.

---

**Tabs created by `setupSheets()`:**
- `Overview` — status counts and upcoming matches
- `Bookings` — one row per booking (`Status` starts as `New`, newest on row 2)
- `School & venue requests` — multi-day / school / turf venue requests
- `Enquiries` — contact form messages

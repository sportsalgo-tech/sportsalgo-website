> Historical setup only. Follow docs/SUPABASE_INTEGRATION.md at the repository root. Do not enable legacy writes.

# Google Apps Script Deployment & Cutover Runbook (`admin/Code.gs`)

This runbook upgrades the live SportsAlgo Google Apps Script backend (`admin/Code.gs`) safely without disrupting public website booking submissions.

---

## 1. Pre-Deployment Checklist

1. Generate a strong 64-character random HMAC secret locally (never commit this value):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Keep a local backup of your current Apps Script code — `admin/Code.v1.backup.gs` in this repository is an exact snapshot of the original v1 script.
3. Open your live Google Sheet (`SportsAlgo bookings`) and copy its Spreadsheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`

---

## 2. Update Script Properties (Before Deploying New Code)

1. In your live Google Sheet, open **Extensions -> Apps Script**.
2. Click **Project Settings** (gear icon on the left sidebar).
3. Under **Script Properties**, add:
   - `ADMIN_HMAC_SECRET` = the 64-character secret generated in Step 1.
   - `SPREADSHEET_ID` = `<SPREADSHEET_ID>` from Step 1.
4. Click **Save script properties**.

---

## 3. Deploy Upgraded `admin/Code.gs`

1. Open **Editor** (`<>`) in Apps Script and replace `Code.gs` with the full contents of `admin/Code.gs` from this repository.
2. Save the file (`Ctrl+S` / Save icon).
3. Click **Deploy -> Manage deployments**.
4. Edit the active Web App deployment (**pencil icon -> Version: New version**):
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - Click **Deploy**. (Using **Manage deployments** keeps your existing `/exec` URL unchanged so public forms never experience downtime.)
5. Verify GET health check in a browser by visiting the `/exec` URL:
   - Expected output: `SportsAlgo booking log is running.`

---

## 4. Configure Server Secret & Read-Only Verification

1. Add `APPS_SCRIPT_ADMIN_SECRET` (same value as `ADMIN_HMAC_SECRET`) to:
   - Local `.env.local`
   - Vercel **Project Settings -> Environment Variables**
2. Keep `ENABLE_SHEETS_WRITES="false"` initially.
3. Open `/admin/` in the Admin PWA, sign in with your authorized Google account, and confirm:
   - Dashboard metrics, Bookings, Calendar, School/Venue Requests, Enquiries, and Payments populate accurately from the live sheet.
   - Existing `Map pin` links open the Google Maps pin correctly (formulas preserved).
   - A test public form submission on `/book` still writes a `New` row and sends an email notification.

---

## 5. Enable Live Administrative Writes

Once read sync and public submissions are verified:
1. Set `ENABLE_SHEETS_WRITES="true"` in `.env.local` (for local testing) and Vercel Environment Variables, then redeploy Vercel.
2. In `/admin/bookings`, open a test booking row, update `Status` and `Internal notes`, save, and verify:
   - The change appears immediately in the Google Sheet.
   - Refreshing `/admin/` reflects the updated status and preserves the `Map pin` formula.
   - Settings (`/admin/settings`) reports **Live Apps Script Writes Enabled**.

# Booking log: Google Sheet setup (about 5 minutes, done once)

Every booking, school/venue quote request and contact-form message from the website is saved as a row in a Google Sheet. The sheet is the admin panel:

- **Bookings**, **School & venue requests** and **Enquiries** tabs, newest first.
- A **Status** dropdown on every row: New → Contacted → Confirmed → Advance paid → Completed (or Cancelled). Each status has its own colour.
- A **Dashboard** tab: how many requests are waiting for a reply, this week's numbers, and a list of upcoming matches.
- An email alert for every new request.
- Free. No server, no card, no extra accounts. It runs on the Google account of whoever does the deploy below.

The sheet already exists in Sanidhya's Drive: **SportsAlgo — Website Bookings**, shared with Ruturaj as an editor.

## Steps (anyone with edit access to the sheet, on a laptop)

1. Open **SportsAlgo — Website Bookings** in Google Sheets.
2. **Extensions → Apps Script**. A new tab opens with an empty `Code.gs`.
3. Delete what's there, paste in the whole of `admin/Code.gs` from this folder, and click **Save** (the disk icon).
4. At the top of the file, `NOTIFY_EMAIL` is already set to `sanidhya494@gmail.com`. Add more addresses separated by commas if needed.
5. Pick **setup** in the function menu next to **Run**, then click **Run**.
   - Google asks for permission: **Review permissions** → choose your account → **Advanced** → **Go to (project name) (unsafe)** → **Allow**. ("Unsafe" only means Google hasn't reviewed your own script.)
   - Back in the sheet, you should now see the Dashboard, Bookings, School & venue requests and Enquiries tabs.
6. **Deploy → New deployment** → click the gear icon → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.
7. Paste that URL into `site/site-config.js` → `BOOKINGS_SHEET_URL`, then redeploy the website.

To check it's working: in the Apps Script editor, pick **testBooking** and click **Run**. A test row appears in Bookings and the alert email arrives. Delete the row afterwards. Then make a real test booking on the live site.

## Good to know

- **"Anyone" access** only lets someone *add* a row by sending data to the URL. Nobody can read the sheet unless it's shared with them.
- **If you edit Code.gs later**, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL. "New deployment" would make a new URL.
- **Sharing with the team:** share the sheet like any Google Sheet (Editor for people who update statuses). The Google Sheets phone app works well for checking it on the go.
- **WhatsApp still runs alongside it.** The visitor's message still opens in WhatsApp, so you can reply there. The sheet means a request isn't lost if they never tap Send.
- **Limits:** Gmail accounts can send about 100 alert emails a day from Apps Script, which is plenty here.

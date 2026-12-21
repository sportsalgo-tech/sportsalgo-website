# SportsAlgo handover

Start with [the release guide](docs/SUPABASE_INTEGRATION.md). Production cutover requires review, backups, staging tests and approval.

Edit public pages under source/. The shared site/support.js runtime loads templates embedded by tools/build.py. Preserve Nav, Footer, LogoWall, footage, theme, Maps and the Connect QR page. The mobile operations PWA lives under src/ and admin-public/. The complete operations interface remains in source/Admin.dc.html.

Run npm ci then python tools/build.py for public pages or npm run build for both interfaces and asset checks. Vercel builds from the repository root and serves site/. Never publish the whole checkout, API source or handover archives as static files. Use npm run dev for local server routes.

See [Accounts](ACCOUNTS.md) for staff workflows. Supabase is the sole business store in this build. WhatsApp remains an optional communication action. The Apps Script source in admin/ is archival. Preserve historical spreadsheets and Firebase identity exports until reconciliation is signed off.

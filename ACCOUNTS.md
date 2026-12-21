# SportsAlgo accounts

Choose **Continue with Google**. First sign-in establishes a profile keyed by the Supabase Auth UUID. Fill missing name, contact email and phone, then review the booking before submitting. Club and WhatsApp consent are optional. My account allows contact edits. A manually entered number is a business contact only.

Open a booking to pay a confirmed amount. Check the booking and provider receipt before retrying an interrupted checkout. Redeem an organiser code in My account to join an event. Paid event videos require a separate purchase.

Sanidhya and Piyush should sign in separately with their approved Google identities. A trusted operator must [provision each UUID](docs/SUPABASE_INTEGRATION.md#admin-provisioning).

- /admin/ provides the mobile dashboard, calendar, follow-up, notes and enquiry management.
- /admin-v4 handles quotes, advance and balance requests, manual receipts, match completion, videos, events and access codes. Use the management link on the PWA booking to open the full portal.
- Mark a match played after coverage. Only a completed, fully paid booking unlocks published footage. Check the ledger before entering manual receipts.
- Use signed Bunny playback for restricted videos. Never use the full YouTube upload as a teaser. Unlisted links can be shared.
- Check stored records before retrying a notification. Sign out on shared devices.

# SportsAlgo Supabase integration

## Release status

Read-only hosted Auth settings confirmed Google enabled. The configured SDK returned HTTP 403 and PostgreSQL 42501 on zero-row reads of profiles, bookings and messages. A probe including profiles.auth_email returned 400. Check project selection, grants and the schema before enabling traffic. No hosted SQL, imports, financial transactions or deployments were performed.

## Architecture

Root api/*.js functions delegate to server/v4. The TypeScript api/admin/* handlers reuse the same guard and map Supabase records to the existing PWA. The browser loads the pinned UMD SDK and one site/account.js client per page. The sa-auth session persists and refreshes automatically. A 15-minute sessionStorage entry preserves an allowlisted destination and limited same-account booking drafts. The callback clears its URL, exchanges a PKCE code once and fetches /api/me before returning through profile completion if necessary. Login never submits a booking. [Supabase PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

The API verifies the bearer token using Auth getUser and a publishable client. A distinct secret client performs authorized database operations. All nine tables have RLS and API-only grants. The redeem_code RPC uses the server-derived user UUID. Settlement and entitlement changes run inside the payment write transaction. [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)

## Configuration and local tests

Use Node 22, npm and Python 3. Keep .env and .env.local private. Use .env.example only for new checkouts. Environment variables override local settings. Use separate staging credentials before submitting local forms.

| Variables | Use |
| --- | --- |
| SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | Both browser and server. Use the matching sb_publishable key. |
| SUPABASE_SECRET_KEY | Server only. Use the matching sb_secret key. |
| SUPABASE_JWKS_URL | Optional and unused because Auth verifies tokens directly. |
| SITE_URL | Set the canonical origin for each deployment. Email links otherwise default to https://sportsalgo.in. |
| VITE_GOOGLE_MAPS_API_KEY, VITE_GOOGLE_MAP_ID | Public Maps settings. Restrict to approved APIs and referrers. |
| WHATSAPP_NUMBER, YOUTUBE_CHANNEL | Public contact and channel settings. |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET | Server. Only the checkout key ID is returned to the customer. |
| RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO, ADMIN_EMAILS | Server. Verify the domain and set comma-separated staff recipients. |
| BUNNY_LIBRARY_ID, BUNNY_TOKEN_KEY | Server. Enable matching library token security. |

Never prefix secrets with VITE_. Python allowlists settings in ignored site/site-config.js and copies the SDK from node_modules. Restart development after configuration changes.

    npm ci
    python tools/build.py
    npm run dev
    npm run build
    npm run lint
    npm test
    npm run test:db
    npm run test:browser

The integrated dev server uses http://localhost:3000. The browser test needs Edge or BROWSER_CHANNEL=chrome. It starts a local server, checks anonymous API denials, then intercepts OAuth and business requests. Database tests always create a disposable in-memory PostgreSQL instance using PGlite with a stub Auth schema and mocked providers. They never read PGURL.

## Google and Vercel

1. In Google Cloud authorize the callback shown in Supabase Google provider settings, normally https://PROJECT_REF.supabase.co/auth/v1/callback. Store Google credentials only in Supabase.
2. In Supabase Auth URL Configuration set Site URL to the approved origin. Allow http://localhost:3000/auth/callback, https://PREVIEW_HOST/auth/callback and https://PRODUCTION_HOST/auth/callback using each exact approved host. Avoid wildcard redirects.
3. Set Vercel root to the repository root, build command npm run build and output site. Scope preview to staging. Set build variables and private function variables separately. The callback rewrite targets /callback.html with absolute assets. Confirm the PWA worker skips authenticated APIs and updates its shell.
4. Test HTTPS preview with a human using approved Google accounts. Exercise cancellation, repeat login, /book?service=coverage, profile completion, refresh, two-account isolation, staff denial and approval, QR and Maps. Verify API no-store headers. Obtain approval before promoting.

## Database rollout

Export the current schema, grants, policies, functions, triggers and counts. Compare with supabase/schema.sql. Verify the Data API exposes the intended schema and service_role has schema usage and table privileges. Check from a trusted SQL editor.

    select table_name,column_name,data_type from information_schema.columns
    where table_schema='public' order by table_name,ordinal_position;
    select table_name,grantee,privilege_type from information_schema.role_table_grants
    where table_schema='public' and grantee in ('anon','authenticated','service_role');
    select tablename,policyname,cmd from pg_policies where schemaname='public';
    select event_object_table,trigger_name,action_statement from information_schema.triggers
    where event_object_schema in ('public','auth');

- **Empty project** — keep traffic off. Apply supabase/schema.sql once, then 202612180001_google.sql and 202612180002_settlement.sql under supabase/migrations in order.
- **Existing v4 tables** — back up and test restore in isolation. Review schema differences and the on_auth_user_created trigger. Apply only pending migrations once. Adapt partial schemas before proceeding. Check custom column grants, views and other RPCs for alternate access.
- **Production records** — obtain approval, freeze writes, take a fresh backup including Auth and payments, rehearse on a protected clone and reconcile before reopening. Compare administrator UUIDs and consent evidence. Historical default-true flags alone do not establish consent. Neither migration rewrites admin roles or replays old receipts.

Repeat server zero-row reads. Verify anonymous and authenticated clients cannot select internal_note, videos, payments or messages or execute redeem_code. Test authorized API access and cross-account denial. Reconcile balances and entitlements.

## Admin provisioning

After Sanidhya and Piyush each sign in, independently confirm each Google address and inspect its Auth identity. A trusted operator should run this for each person, replacing both placeholders. Verify exactly one expected UUID is returned. Revoke with is_admin=false for that UUID and retest access.

    update public.profiles p set is_admin=true from auth.users u
    where p.id=u.id and u.id='<verified-uuid>'::uuid
      and lower(u.email)=lower('<approved-google-email>')
      and u.email_confirmed_at is not null
      and exists (select 1 from auth.identities i where i.user_id=u.id
        and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email))
    returning p.id,p.is_admin;

## Payments and delivery

Use Razorpay test keys and capture. Subscribe /api/razorpay-webhook to order.paid, payment.captured and payment.failed with the matching signing secret and raw body. Both success paths check the provider receipt against the saved order, capture status, INR and amount. [Razorpay payment lookup](https://razorpay.com/docs/api/payments/fetch-with-id/)

Exercise duplicate callbacks and verify a single entitlement. Separate open orders can still be charged externally. A stale or excessive capture rejected during settlement requires provider reconciliation and possibly a refund. Monitor webhook retries. Check manual transfers before recording them.

Resend templates live in server/v4/_lib/emails.js. Storage precedes delivery. Check logs and the stored record before resending. Use distinct teasers and signed Bunny playback. YouTube cannot prevent redistribution after disclosure.

## Legacy data and rollback

Firebase authenticated administrators. No local Firestore business store was identified. A tracked example included the Apps Script deployment URL. Retire or rotate that endpoint and its signing secret after export and approved cutover. Restrict or retire obsolete Firebase client keys.

Export Firebase Auth IDs and all Sheets tabs with checksums. Preserve reference, row provenance, raw dates and amounts. Map teams and schools to bookings, enquiries to messages and verified receipts to payments. Maintain an import ledger keyed by source and immutable external ID, assigning stable export IDs where missing. Bind ownership only through verified matching. Quarantine duplicates, unmatched owners and uncertain receipts. Exclude demo rows. Dry-run twice on a clone, reconcile counts, totals and rejected IDs, and obtain approval before importing or switching writers. Never infer admin roles from email alone.

For rollback pause writes and webhook processing, retain incoming events, snapshot changes and revert to the last approved deployment. Keep legacy writers disabled until deltas are reconciled. Restore backups to a separate project if necessary and replay verified events once. Never reset Auth, drop tables or rerun baseline SQL.

Facebook requires Meta OAuth configuration, approved redirects and consent review. WhatsApp OTP requires an approved sender and templates, secure server delivery, expiry, throttling, replay prevention and verified account linking. Neither is enabled.

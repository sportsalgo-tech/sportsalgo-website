# SportsAlgo v4 execution report

## Starting point

The clean checkout was C:/Users/bhome/OneDrive/Desktop/SportsAlgo/SportsAlgo_Website_Handover, branch preview/v4-step1, HEAD 3eaac900084eda7c2b011a5673e22480bfa431ad, origin https://github.com/sportsalgo-tech/sportsalgo-website.git. No branch change, commit, push, merge, preview or production deployment was made.

The active root had a static website and existing React PWA using Firebase Auth, email allowlisting, Apps Script and Sheets, plus phone and demo logic on public pages. The v4 API, schema, account guide and database tests existed in the ignored local handover. The ZIP and extracted handover remain intact. No local Firestore persistence or required Twilio integration was found. Hosted Firebase users and Sheet contents were not enumerated or exported. Their production status remains unknown. Follow the [legacy reconciliation plan](SUPABASE_INTEGRATION.md#legacy-data-and-rollback) before any switch.

## Implementation

- Removed Firebase SDKs, proxy, server verification and the active Sheets adapter and browser logging. The archived Apps Script code remains outside the deployed site. The former client configuration exposed a deployment URL. Retire that endpoint after approved transition. No private environment values were found in the tested output.
- Upgraded the UMD SDK from 2.120.0 and pinned both SDKs at 2.120.1. Root npm lockfile controls installation. No legacy anon or service-role variable fallback. Supabase Auth performs token validation. JWKS configuration is unused.
- Added Google PKCE, shared session guards, return allowlist, callback cleanup, contact completion and limited reauthentication drafts. No automatic booking replay. Disabled demo, SMS and mock production paths. The PWA uses the same session and independent server-side admin checks.
- Restored nine v4 handlers outside static output. Profiles distinguish immutable authentication fields from business contact details. Booking APIs derive the owner from Auth, validate consent and contacts, store the booking and deduplicate request IDs. Customer responses omit internal notes.
- Added two versioned migrations for identity triggers, grants, follow-up fields, booking uniqueness and atomic settlement. Both applied only to disposable PGlite, none to a hosted database. Staff can manage notes and follow-up from the PWA. Quotes, payment recording, events and videos use /admin-v4.
- Verified Razorpay signatures and capture checks with stubs. The settlement trigger locks bookings or inserts video purchases atomically. Signed Bunny embeds require configuration. Enquiries persist before Resend delivery. See the release guide for outstanding reconciliation risks.

## Evidence and limits

| Check | Outcome |
| --- | --- |
| Baseline | 54 existing unit tests and 39 v4 lifecycle checks passed after adapting the disposable database harness and date conversion |
| Build | Python generation, TypeScript, Vite and public asset secret checks passed. Vite leaves the three shared classic scripts external as intended. |
| Current tests | 23 unit tests passed, ESLint passed. Obsolete Firebase and Sheets tests were retired. |
| Database | 45 isolated checks passed with stub Auth, Razorpay and Resend. PGlite serializes work and does not establish production multi-connection performance. |
| Headless Edge | 13 routes at 320, 360, 375, 390, 412, 430, 768, 1024 and 1440 pixels. Checked document overflow and page errors. Mocked cancellation, invalid callback, one exchange, profile completion, booking return, refresh and logout. Five unauthenticated local API checks returned 401. |
| Hosted | Google enabled in Auth settings. Zero-row SDK reads failed 403 / 42501. Schema compatibility and effective grants remain unconfirmed. |
| Pending | SITE_URL missing locally. No human Google sign-in, hosted writes, live payment, real mail, real signed playback, installed mobile PWA or preview verification. No approval for production switch. |

## File inventory

M means modified, D removed and ?? added locally. Generated site-config.js and site/admin/ remain ignored. The vendor SDK is copied by the build.

### Generated pages and SDK

- M site/About.dc.html
- M site/Account.dc.html
- M site/Admin.dc.html
- M site/Book.dc.html
- M site/Connect.dc.html
- M site/Contact.dc.html
- M site/FAQ.dc.html
- M site/Login.dc.html
- M site/Main.dc.html
- M site/Process.dc.html
- M site/Services.dc.html
- M site/Watch.dc.html
- M site/index.html
- M site/vendor/supabase.js
- ?? site/callback.html

### Source, runtime, documentation and tests

- M .env.example
- M HANDOVER.md
- M README.md
- M admin-public/sw.js
- M admin/SETUP.md
- M api/admin/auth/verify.ts
- M api/admin/bookings.ts
- M api/admin/dashboard.ts
- M api/admin/enquiries.ts
- M api/admin/events.ts
- M api/admin/health.ts
- M api/admin/snapshot.ts
- M docs/APPS_SCRIPT_DEPLOYMENT.md
- M docs/INTEGRATION_GUIDE.md
- M guide.md
- M index.html
- M package-lock.json
- M package.json
- D server/auth/firebaseAdmin.ts
- M server/http/apiHelpers.ts
- D server/integrations/appsScriptClient.ts
- M server/services/operationsService.ts
- D server/utils/sheetsParser.ts
- M site/account.js
- D site/booking-log.js
- D site/site-config.example.js
- M source/About.dc.html
- M source/Account.dc.html
- M source/Admin.dc.html
- M source/Book.dc.html
- M source/Contact.dc.html
- M source/Login.dc.html
- M source/Services.dc.html
- M source/Watch.dc.html
- M src/components/common/BookingDetailModal.tsx
- M src/components/common/SyncStatusBar.tsx
- D src/config/firebase.ts
- M src/context/AuthContext.tsx
- M src/layouts/AppLayout.tsx
- M src/main.tsx
- M src/pages/auth/LoginPage.tsx
- M src/pages/bookings/BookingsPage.tsx
- M src/pages/dashboard/DashboardPage.tsx
- M src/pages/enquiries/EnquiriesPage.tsx
- M src/pages/events/EventsPage.tsx
- M src/pages/payments/PaymentsPage.tsx
- M src/pages/settings/SettingsPage.tsx
- M src/services/apiClient.ts
- M src/types/index.ts
- M src/vite-env.d.ts
- D tests/unit/adminEndpoints.test.ts
- D tests/unit/appsScriptClient.test.ts
- D tests/unit/appsScriptContract.test.ts
- M tests/unit/authRouting.test.ts
- D tests/unit/envLoading.test.ts
- D tests/unit/firebaseAuth.test.ts
- D tests/unit/firebaseClient.test.tsx
- D tests/unit/sheetsParser.test.ts
- M tools/build-all.mjs
- M tools/build.py
- M vercel.json
- M vite.config.ts
- ?? ACCOUNTS.md
- ?? api/admin.js
- ?? api/bookings.js
- ?? api/contact.js
- ?? api/me.js
- ?? api/pay-verify.js
- ?? api/pay.js
- ?? api/razorpay-webhook.js
- ?? api/redeem.js
- ?? api/videos.js
- ?? docs/SUPABASE_EXECUTION_REPORT.md
- ?? docs/SUPABASE_INTEGRATION.md
- ?? server/auth/admin.ts
- ?? server/integrations/operations.ts
- ?? server/v4/_lib/core.js
- ?? server/v4/_lib/emails.js
- ?? server/v4/admin.js
- ?? server/v4/bookings.js
- ?? server/v4/contact.js
- ?? server/v4/me.js
- ?? server/v4/package.json
- ?? server/v4/pay-verify.js
- ?? server/v4/pay.js
- ?? server/v4/razorpay-webhook.js
- ?? server/v4/redeem.js
- ?? server/v4/videos.js
- ?? site/google.svg
- ?? source/callback.html
- ?? supabase/migrations/202612180001_google.sql
- ?? supabase/migrations/202612180002_settlement.sql
- ?? supabase/schema.sql
- ?? tests/browser.mjs
- ?? tests/db/fake-supabase.js
- ?? tests/db/lifecycle.test.js
- ?? tests/db/package.json
- ?? tests/db/supabase-auth-stub.sql
- ?? tests/unit/supabaseAdmin.test.ts


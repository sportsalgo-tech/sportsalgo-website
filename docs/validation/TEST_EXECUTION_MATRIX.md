# Test Execution Matrix

| Test ID | Module | Scenario | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| T-01 | Build & Types | `npm run build` (`build.py`, `tsc --noEmit`, `vite build`, secret scan) | Exit 0, all 14 pages + Admin PWA built, 0 leaked secrets | Exit 0, 14 pages + `site/admin/` built | PASS |
| T-02 | Code Quality | `npm run lint` (`eslint src server api --max-warnings 0`) | 0 errors, 0 warnings | 0 errors, 0 warnings | PASS |
| T-03 | Unit & API Consolidation | `npm test` (7 files, 28 tests) | All 28 tests pass; 6 functions in `api/` | 7/7 files, 28/28 tests passed | PASS |
| T-04 | DB Lifecycle & Payments | `npm run test:db` (45 isolated PGlite checks) | Bookings, Razorpay signatures, webhooks, event codes, Bunny/YT pass | 45/45 checks passed | PASS |
| T-05 | V4 Portal, Video & Live | `node tests/db/v4_portal_live.test.js` (5 PGlite suites) | Profile, multi-video, revocation, live expiry, admin allowlist pass | 5/5 suites passed | PASS |
| T-06 | Browser Regression | `npm run test:browser` (13 routes x 9 viewports, intercepted APIs) | 401 on anon APIs, 0 overflow, OAuth/book/account pass | All 13 routes x 9 viewports passed | PASS |
| T-07 | Auth Error Recovery | `/account` and `/book` when `GET /api/me` returns HTTP 500 | Renders `ACCOUNT UNAVAILABLE` + `RETRY` button | Verified in Playwright | PASS |
| T-08 | Request Deduplication | Authenticated `/account` and `/book` `GET /api/me` count | Exactly 1 `/api/me` call per page load | Verified: `1` on `/account`, `1` on `/book` | PASS |
| T-09 | Responsive Layout | `/live` & `/login` across 11 widths (`320`–`1920`) | 0 horizontal overflow, 0 page errors | 0 overflow across all 11 widths | PASS |
| T-10 | Hosted Supabase Schema | Read-only `service_role` probe of 6 tables | All tables & V4 columns return `OK` | Verified `OK` on all 6 tables | PASS |
| T-11 | Live Google OAuth | Real Google Sign-In on Preview & `localhost:3000` | Redirects to `/auth/callback` and signs in | Requires Supabase Redirect URLs + Preview deploy | BLOCKED |
| T-12 | Live Email OTP / Reset | Real email delivery via Resend SMTP (`admin@sportsalgo.in`) | OTP/reset emails delivered to customer inbox | Pending `sportsalgo.in` DNS verification in Resend | BLOCKED |
| T-13 | Live XbotGo / Razorpay | Real XbotGo embed & Razorpay test checkout | Live stream embeds & test payment settles | Pending live stream & test keys on Preview | NOT RUN |

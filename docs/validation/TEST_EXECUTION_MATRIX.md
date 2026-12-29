# Test Execution Matrix (Updated)

| Test ID | Module | Scenario | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| T-01 | Build & Types | `npm run build` (`build.py`, `tsc --noEmit`, `vite build`, secret scan) | Exit 0, all 14 pages + Admin PWA built, 0 leaked secrets | Exit 0, 14 pages + `site/admin/` built | PASS |
| T-02 | Code Quality | `npm run lint` (`eslint src server api --max-warnings 0`) | 0 errors, 0 warnings | 0 errors, 0 warnings | PASS |
| T-03 | Unit & API Consolidation | `npm test` (7 files, 28 tests) | All 28 tests pass; 6 functions in `api/` | 7/7 files, 28/28 tests passed | PASS |
| T-04 | DB Lifecycle & Payments | `npm run test:db` (45 isolated PGlite checks) | Bookings, Razorpay signatures, webhooks, event codes, Bunny/YT pass | 45/45 checks passed | PASS |
| T-05 | V4 Portal, Video & Live | `node tests/db/v4_portal_live.test.js` (5 PGlite suites) | Profile, multi-video, revocation, live expiry, admin allowlist pass | 5/5 suites passed | PASS |
| T-06 | Browser Regression | `npm run test:browser` (13 routes x 9 viewports, intercepted APIs) | 401 on anon APIs, 0 overflow, OAuth/book/account pass | All 13 routes x 9 viewports passed | PASS |
| T-07 | Auth Error Recovery | `/account` and `/book` when `GET /api/me` returns HTTP 500 | Renders `ACCOUNT UNAVAILABLE` + `RETRY` button | Verified in Playwright | PASS |
| T-08 | Request Deduplication & Cache | Authenticated `/account` and `/book` `GET /api/me` count + `_meGen` race fix | Exactly 1 `/api/me` call per load; logout invalidates in-flight cache | Verified `1` on `/account` & `/book`; `_meGen` added | PASS |
| T-09 | Responsive Layout | `/live` & `/login` across 11 widths (`320`–`1920`) | 0 horizontal overflow, 0 page errors | 0 overflow across all 11 widths | PASS |
| T-10 | Hosted Supabase Schema | Read-only `service_role` probe of 6 tables | All tables & V4 columns return `OK` | Verified `OK` on all 6 tables | PASS |
| T-11 | Live Google OAuth | Real Google Sign-In on Preview & `localhost:3000` | Redirects to `/auth/callback` and signs in | Requires Supabase Redirect URLs + Preview deploy | BLOCKED |
| T-12 | Live Email OTP / Reset | Real email delivery via Resend SMTP (`admin@sportsalgo.in`) | OTP/reset emails delivered to customer inbox | Pending `sportsalgo.in` DNS verification in Resend | BLOCKED |
| T-13A | Live Razorpay Test Checkout | Real Razorpay test-mode order, checkout & webhook | Test payment settles and updates booking | `RAZORPAY_KEY_ID` / `SECRET` not configured locally | BLOCKED |
| T-13B | Live XbotGo & Video Delivery | Real XbotGo embed/fallback & live YouTube/Bunny playback | Authorized customer plays stream/video; others denied | Requires live XbotGo stream URL on Preview | NOT RUN |
| T-14 | Hosted Supabase Anon RLS | Direct `anon` (`SUPABASE_PUBLISHABLE_KEY`) `SELECT *` on all 13 tables | All 13 tables deny anonymous reads (`42501`) | All 13 tables returned `42501 permission denied` | PASS |
| T-15 | Hosted Auth Settings | `GET /auth/v1/settings` on `glfnkkktxheouiazyvtk.supabase.co` | `google: true`, `email: true`, `phone: false`, `facebook: false` | Verified exact provider flags | PASS |
| T-16 | Hosted Vercel Performance | Playwright cold/warm measurements on `sportsalgo-website-site.vercel.app` | LCP <= 2.5s, CLS <= 0.1, 0 failed assets | Cold LCP 368–1840ms, CLS <= 0.0672, `/api/live` 200 | PASS |
| T-17 | Hosted E2E Booking Lifecycle | Real multi-user Customer A/B + Admin booking journey on Preview | Customer creates, Admin updates, Customer B denied | Pending Preview deploy of `feature/final-production-validation` | NOT RUN |
| T-18 | Physical-Device Acceptance | Manual Android Chrome, iPhone Safari, Desktop Chrome/Edge UAT | All interactive flows verified on physical hardware | Checklist prepared; awaiting founder UAT | NOT RUN |

**Totals:** 19 applicable test cases — **13 PASS**, **0 FAIL**, **3 BLOCKED** (`T-11`, `T-12`, `T-13A`), **3 NOT RUN** (`T-13B`, `T-17`, `T-18`).

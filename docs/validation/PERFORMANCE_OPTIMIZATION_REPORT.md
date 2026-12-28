# Performance Optimization Report

**Environment:** Local Vite Dev Server (`http://127.0.0.1`), Microsoft Edge Headless (`1440x900`, Service Workers blocked)

## 1. Root Causes Identified
1. **Duplicate `GET /api/me` Waterfall:** Both `/account` and `/book` called `SA.requireAuth()` (which fetched `/api/me`) and then immediately called `loadLists()` / `SA.prefill()`, firing a second redundant `GET /api/me` request.
2. **Indefinite Loading on API/Network Failure:** `SA.requireAuth()` swallowed `/api/me` errors and returned `null`, leaving `Account.dc.html` stuck on `LOADING…` and `Book.dc.html` stuck on `VERIFYING YOUR SESSION…`, with no request timeout.
3. **Render-Blocking `<head>` Scripts:** `tools/build.py` emitted synchronous `<script>` tags for `site-config.js`, `social-config.js`, `vendor/supabase.js` (223 KB), `account.js`, and `support.js` in `<head>`, even though `support.js` boots on `DOMContentLoaded`.

## 2. Optimizations Applied
1. Added 12s `AbortController` timeout, in-flight request deduplication (`_meInFlight`), and a 15s user-scoped `_meCache` (cleared on `logout()`, `POST /api/me`, and `onAuthStateChange`) in `site/account.js`.
2. Updated `Account.dc.html` and `Book.dc.html` to reuse `res.me` from `SA.requireAuth({ returnError: true })` and render an actionable `ACCOUNT UNAVAILABLE` + `RETRY` card on failure.
3. Added `defer` to `<head>` scripts in `tools/build.py` while preserving execution order before `DOMContentLoaded`.

## 3. Before-versus-After Measurements (1 Run Each, Lab Emulation)

| Metric | Baseline | Optimized | Difference | Improvement |
| --- | --- | --- | --- | --- |
| `/account` `/api/me` calls (auth) | 2 | 1 | -1 | -50.0% |
| `/book` `/api/me` calls (auth) | 2 | 1 | -1 | -50.0% |
| `/home` Cold LCP | 272 ms | 228 ms | -44 ms | -16.2% |
| `/services` Cold LCP | 144 ms | 132 ms | -12 ms | -8.3% |
| `/admin/` Warm LCP | 380 ms | 208 ms | -172 ms | -45.3% |
| `/home` Cold CLS | 0.0204 | 0.0204 | 0 | 0% (target <= 0.1) |
| `/admin/` Cold LCP | 1884 ms | 1804 ms | -80 ms | -4.2% (target <= 2500 ms) |

**Remaining Bottleneck:** `site/vendor/supabase.js` (223 KB UMD) and `support.js` client-side `<x-dc>` parsing on `.dc.html` pages; acceptable for current targets (LCP < 2.5s, CLS < 0.1).

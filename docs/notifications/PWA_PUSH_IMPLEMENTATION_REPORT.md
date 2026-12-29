# SportsAlgo Admin PWA — VAPID Push Implementation Report

**Branch:** `feature/admin-pwa-push-notifications`  
**Verdict:** **IMPLEMENTED — READY FOR STAGING CONFIGURATION**

## Summary of Implementation
- **Database Migration:** `supabase/migrations/202612290001_admin_pwa_push.sql` + read-only verification `supabase/verify_admin_pwa_push.sql`.
- **Backend Service & Dispatcher:** `server/v4/_lib/push.js` using `web-push` (`4.0.0`), strict SSRF endpoint allowlisting (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`), exponential backoff, `404`/`410` auto-deactivation, and zero-PII payloads.
- **API Routing:** Integrated into `server/admin/push.ts` + `api/admin-console.ts` + `vercel.json` (`/api/admin/push/{public-key,status,subscribe,test,dispatch}`), keeping total Vercel functions at **6** (Hobby-plan compliant).
- **Booking Integration:** `server/v4/bookings.js` dispatches due events with a 1500ms cap in parallel with emails; booking persistence never fails if push fails or VAPID is unconfigured.
- **Service Worker & Admin UI:** `admin-public/sw.js` (`sportsalgo-admin-shell-v5`) handles `push` and `notificationclick`; `src/components/settings/PushNotificationsCard.tsx` manages permission/subscription/test UI; `src/pages/bookings/BookingsPage.tsx` deep-links `?ref=SA-...`; `src/context/AuthContext.tsx` deactivates the device subscription on explicit logout.
- **Bundle Impact:** `site/admin/assets/index-*.js` grew by `+9.99 kB` (`+2.44 kB` gzip).

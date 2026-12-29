# Admin PWA Push Notification Test Matrix

| ID | Category | Scenario | Status | Evidence |
| --- | --- | --- | --- | --- |
| P-01 | DB & Outbox | Migration `202612290001_admin_pwa_push.sql` applies cleanly | PASS | `tests/db/admin_push.test.js` (PGlite) |
| P-02 | DB & Outbox | Booking insert atomically creates `BOOKING_CREATED`; `request_id` retry & `UPDATE` & historical backfill do not duplicate | PASS | `tests/db/admin_push.test.js` |
| P-03 | DB & Outbox | `claim_due_notification_events` claims rows & recovers expired leases | PASS | `tests/db/admin_push.test.js` |
| P-04 | Security | SSRF/private/non-HTTPS/unapproved endpoints rejected; Chrome/Firefox/Apple accepted | PASS | `tests/unit/adminPush.test.ts` |
| P-05 | Security | Unauthenticated `/api/admin/push/*` & `/api/admin/push/dispatch` rejected (`401`/`503`) | PASS | `tests/unit/adminPush.test.ts` |
| P-06 | Security | Cross-admin active endpoint reassignment rejected (`409`); revoked admin excluded from dispatch | PASS | `tests/db/admin_push.test.js` |
| P-07 | Reliability | Missing VAPID keys do not break `POST /api/bookings`; `410` deactivates expired subscription; test push rate-limited (`429`) | PASS | `tests/db/admin_push.test.js`, `tests/unit/adminPush.test.ts` |
| P-08 | Regression | `npm run build`, `npm run lint`, `npm test` (32/32), `npm run test:db` (45/45), `v4_portal_live` (5/5), `npm run test:browser` | PASS | Executed after final edit |
| P-09 | Physical Device | Real Android Chrome / iPhone Safari / Desktop Edge foreground, background & locked-screen receipt | NOT RUN | Pending Preview deploy & owner UAT |

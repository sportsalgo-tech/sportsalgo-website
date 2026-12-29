# Owner Configuration & Physical-Device Acceptance Plan

## 1. Supabase Configuration (Staging First)
1. Run read-only pre-checks in `supabase/verify_admin_pwa_push.sql` in **Supabase Dashboard → SQL Editor**.
2. Paste and run `supabase/migrations/202612290001_admin_pwa_push.sql`.
3. Re-run `supabase/verify_admin_pwa_push.sql` to confirm:
   - `admin_push_subscriptions`, `notification_events`, `notification_deliveries` exist with `rowsecurity = true`.
   - Only `service_role` has table grants.
   - `bookings_enqueue_notification` trigger and `claim_due_notification_events` RPC exist.
4. **Rollback:** `drop trigger if exists bookings_enqueue_notification on public.bookings; drop function if exists public.enqueue_booking_created_notification(), public.claim_due_notification_events(integer, integer); drop table if exists public.notification_deliveries, public.notification_events, public.admin_push_subscriptions;`

## 2. Vercel Environment Variables (Preview & Production Separately)
Generate keys once (`npx web-push generate-vapid-keys`) and set in **Vercel → Project → Settings → Environment Variables**:
- `PUSH_NOTIFICATIONS_ENABLED=true` (Server)
- `VAPID_PUBLIC_KEY=<generated-public-key>` (Server; served via `/api/admin/push/public-key`)
- `VAPID_PRIVATE_KEY=<generated-private-key>` (Server-only — never prefix with `VITE_`)
- `VAPID_SUBJECT=mailto:admin@sportsalgo.in` (Server)
- `PUSH_DISPATCH_SECRET=<random-secret>` (Server-only)

## 3. Operational Retry Scheduler & Hosting Limitations
- **Immediate Post-Response Dispatch:** `POST /api/bookings` invokes `ctx.waitUntil(dispatchTask)` (when running on Vercel's `@vercel/request-context`) alongside a `1500ms` bounded `Promise.race` so customer response latency stays low while unfinished push requests continue after the HTTP response is sent.
- **Durable Outbox Recovery:** Any event interrupted before completion keeps `status = 'processing'` with a 60-second `lease_expires_at`, and failed/rate-limited deliveries are scheduled with exponential backoff + jitter (`status = 'partial'`).
- **Retry Endpoint (`POST /api/admin/push/dispatch`):**
  - Protected by `Authorization: Bearer <PUSH_DISPATCH_SECRET>` (constant-time comparison; **never** pass `PUSH_DISPATCH_SECRET` in a URL query parameter) or an authenticated admin JWT.
  - Because **Vercel Hobby** limits cron jobs to once per day and **Supabase Free** does not guarantee `pg_cron`/`pg_net` availability, configure an authenticated external scheduler (e.g., GitHub Actions scheduled workflow every 5–15 minutes or a trusted cron runner) to call:
    ```bash
    curl -X POST https://<your-preview-or-prod-host>/api/admin/push/dispatch \
      -H "Authorization: Bearer $PUSH_DISPATCH_SECRET"
    ```
  - **Limitation:** Without an external 5–15 minute scheduler (or Vercel Pro cron), retries for transient `429`/`5xx` provider failures only run when the next booking arrives or when an admin manually invokes `/api/admin/push/dispatch`.

## 4. Physical-Device Acceptance Checklist
- [ ] **Scenario A (Single Admin — Android Chrome PWA):** Install `/admin/`, enable notifications in Settings, send test notification, lock phone, submit booking from another device, tap notification → opens `/admin/bookings?ref=SA-...`.
- [ ] **Scenario B (3 Admins):** Register all 3 approved admin devices; submit 1 booking → verify 1 `notification_events` row, 3 `notification_deliveries` rows, and receipt on all 3 devices.
- [ ] **Scenario C (Failure & Lifecycle):** Test permission denied, logout deactivation, revoked admin exclusion, and missing VAPID fallback.
- [ ] **Scenario D (Platforms):** Verify Android Chrome PWA, iOS 16.4+ Home Screen PWA, and Desktop Chrome/Edge.

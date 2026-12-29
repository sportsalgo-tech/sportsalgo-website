# SportsAlgo Admin PWA — VAPID Web Push Architecture

## 1. End-to-End Event Flow
1. **Customer Booking (`POST /api/bookings` → `server/v4/bookings.js`)**: Validates session & payload and inserts a row into `public.bookings` (`status = 'requested'`).
2. **Atomic Transactional Outbox (`bookings_enqueue_notification` trigger)**: `AFTER INSERT ON public.bookings` atomically inserts a `BOOKING_CREATED` row into `public.notification_events` with `event_key = 'BOOKING_CREATED:' || new.id::text` (preventing duplicates on `request_id` retries, ignoring `UPDATE`s, and ignoring historical backfills `> 15m` old).
3. **Bounded Immediate Dispatch (`server/v4/_lib/push.js`)**: `bookings.js` invokes `Promise.race([push.dispatchDueEvents(D, { limit: 5 }), 1500ms timeout])` in parallel with transactional emails so customer booking latency is bounded and notification failures never fail a committed booking.
4. **Concurrency-Safe Claiming (`claim_due_notification_events`)**: Uses `FOR UPDATE OF e SKIP LOCKED` with a `claim_token` UUID and 60s `lease_expires_at` so concurrent workers cannot double-process or overwrite newer claims.
5. **Admin Eligibility Revalidation**: Dispatcher queries `profiles` where `is_admin = true` and `admin_push_subscriptions` where `active = true`, ensuring revoked administrators immediately stop receiving alerts.
6. **Service Worker (`admin-public/sw.js`)**: Receives `push` event, validates same-origin `/admin/...` target URL, calls `registration.showNotification(...)` with minimal sanitized payload (`New Booking Request` + booking ref, zero PII), and handles `notificationclick` to focus/navigate to `/admin/bookings?ref=SA-...`.

## 2. Database Schema
- `public.admin_push_subscriptions`: Multi-device endpoints (`p256dh`, `auth`, `device_label`, `active`, `last_accepted_at`, `expires_at`), RLS enabled, `service_role` only.
- `public.notification_events`: Transactional outbox (`BOOKING_CREATED`, `event_key`, `status`, `attempts`, `next_retry_at`, `lease_expires_at`, `claim_token`).
- `public.notification_deliveries`: Per-event, per-subscription delivery log (`unique(event_id, subscription_id)`, `provider_status`, `error_summary`, `accepted_at`).

## 3. Retry & Hosting Note
Because Vercel Hobby plan does not support minute-level cron jobs, failed/timed-out deliveries remain in `notification_events` (`partial`/`pending` with exponential backoff + jitter up to 5 attempts) and can be drained via `POST /api/admin/push/dispatch` (protected by `PUSH_DISPATCH_SECRET` or admin JWT).

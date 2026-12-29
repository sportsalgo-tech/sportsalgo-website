# Official Domain Launch & Rollback Plan

> **Do not execute these production cutover steps until Preview UAT (`FOUNDER_UAT_CHECKLIST.md`) is signed off by the project owner.**

## 1. Pre-Cutover Database Backup
1. In **Supabase Dashboard → Database → Backups**, take a fresh manual backup (or `pg_dump` snapshot) before merging `feature/final-production-validation` to `main`.
2. Confirm `supabase/sync_hosted.sql` is already applied and `profiles.is_admin` is verified only for approved administrator UUIDs.

## 2. Production Environment Variables (Vercel)
Ensure all Production env vars are set in **Vercel → Project → Settings → Environment Variables**:
- `SITE_URL=https://sportsalgo.in`
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- `ADMIN_ALLOWED_EMAILS=sehgal.piyush.91@gmail.com,sanidhya494@gmail.com,bhomeruturaj@gmail.com`
- `WHATSAPP_NUMBER`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (Live keys)
- `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_EMAILS`
- `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY`

## 3. Domain, DNS, Auth & External Provider Cutover
1. **Vercel Custom Domain:** Attach `sportsalgo.in` (and `www.sportsalgo.in` redirect) in Vercel → Domains and update DNS records per Vercel's exact A/CNAME values.
2. **Supabase Auth URLs:** Set **Site URL** to `https://sportsalgo.in` and add `https://sportsalgo.in/auth/callback` and `https://sportsalgo.in/login?mode=reset` to **Redirect URLs**.
3. **Google Cloud OAuth:** Keep `https://glfnkkktxheouiazyvtk.supabase.co/auth/v1/callback` as the authorized redirect URI.
4. **Resend:** Verify SPF, DKIM, and DMARC records for `sportsalgo.in` in Resend Dashboard, then configure Supabase Custom SMTP (`smtp.resend.com`, port `465`, user `resend`, sender `admin@sportsalgo.in`).
5. **Google Maps:** Restrict `VITE_GOOGLE_MAPS_API_KEY` HTTP referrers to `https://sportsalgo.in/*` and approved preview hosts.
6. **Razorpay Webhook:** Point live webhook to `https://sportsalgo.in/api/razorpay-webhook` for `order.paid`, `payment.captured`, and `payment.failed`.

## 4. Post-Deployment Smoke Tests
1. `GET https://sportsalgo.in/api/live` → `200`, `GET https://sportsalgo.in/api/me` → `401`.
2. Google Sign-In → `/auth/callback` → `/account`.
3. Admin Sign-In at `https://sportsalgo.in/admin/`.

## 5. Rollback Strategy
1. In **Vercel → Deployments**, click **Promote to Production** on the last known-good deployment.
2. Do **not** drop tables or reset Auth; if a database rollback is ever required, restore from the pre-cutover Supabase backup.

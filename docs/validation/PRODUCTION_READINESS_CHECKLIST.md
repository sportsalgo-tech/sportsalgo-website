# Production Readiness Checklist

## 1. Vercel Deployment & Serverless Functions
- [x] Consolidated `api/` from 19 functions to **6** functions (within Vercel Hobby 12-function limit).
- [x] `vercel.json` rewrites preserve all `/api/*`, `/admin/*`, `/live`, `/account`, `/book`, `/login`, `/auth/callback` URLs and security headers.
- [ ] Deploy `feature/final-production-validation` (or merged release branch) to **Vercel Preview** and verify `/api/admin/health` and `/api/live`.
- [ ] Confirm Vercel Environment Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ADMIN_ALLOWED_EMAILS`, `SITE_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_EMAILS`.

## 2. Supabase Database & Auth Configuration
- [x] Hosted Supabase schema & `service_role` grants synced via `supabase/sync_hosted.sql`.
- [ ] Add exact **Redirect URLs** in **Supabase Dashboard → Authentication → URL Configuration**:
  - `http://localhost:3000/auth/callback` & `http://localhost:3000/login?mode=reset`
  - `https://<preview-host>/auth/callback` & `https://<preview-host>/login?mode=reset`
  - *(On production cutover only)* `https://<official-domain>/auth/callback` & `https://<official-domain>/login?mode=reset`

## 3. Resend SMTP & Official Domain Cutover (Requires Owner Approval)
- [ ] Verify DNS records (SPF, DKIM, DMARC) for `sportsalgo.in` in Resend.
- [ ] Configure Supabase Custom SMTP (`smtp.resend.com:465`, user `resend`, sender `admin@sportsalgo.in`) and branded templates (`{{ .Token }}`) per `docs/SUPABASE_AUTH_RESEND.md`.
- [ ] Update Google Maps HTTP referrer restrictions and Razorpay live webhook URL when switching to the official domain.
- [ ] Take a fresh Supabase database backup before production cutover; rollback by reverting Vercel deployment to previous release.

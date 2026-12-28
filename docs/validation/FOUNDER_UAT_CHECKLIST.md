# Founder UAT & Physical-Device Acceptance Checklist

Use this checklist on the **Vercel Preview URL** after completing Supabase Redirect URLs and environment variables.

## Part A — Physical-Device & Browser Matrix
Record device model, OS, and browser version for each test pass:
- [ ] **Android Chrome** (Model / OS / Version: ________________________)
- [ ] **iPhone Safari** (Model / OS / Version: ________________________)
- [ ] **Desktop Chrome / Edge** (OS / Version: ________________________)

## Part B — Customer End-to-End Walkthrough
1. **Public Website & Navigation**
   - [ ] Open `/home`, `/services`, `/process`, `/about`, `/faq`, `/contact`, `/connect`, `/live`.
   - [ ] Toggle Dark/Light theme and open/close the mobile navigation drawer; confirm zero horizontal scrolling.
2. **Authentication (`/login` & `/account`)**
   - [ ] Click **Continue with Google** → verify return to `/auth/callback` → lands on `/account` (or onboarding if new).
   - [ ] Refresh `/account` → confirm session persists without re-login.
   - [ ] Update profile fields (City, Preferred Sport, Team) and save → refresh and confirm persistence.
   - [ ] *(After Resend DNS verified)* Test **Email & Password** sign-up/login, **Email OTP** 6-digit code, and **Forgot Password**.
3. **Booking & Google Maps (`/book`)**
   - [ ] Select **Match Coverage + Highlights**, pick sport/date/time, search venue via Google Maps autocomplete, and submit.
   - [ ] Confirm booking reference (`SA-XXXX-XXXX`) appears in `/account` → **My Bookings**.
4. **Admin Operations (`/admin/`)**
   - [ ] Sign in at `/admin/` with `sehgal.piyush.91@gmail.com`, `sanidhya494@gmail.com`, or `bhomeruturaj@gmail.com`.
   - [ ] Confirm/quote the test booking, then open **Video Delivery** (`/admin/videos`) and assign an unlisted YouTube URL.
   - [ ] Open **Live Streaming** (`/admin/live`), link the test booking, enter an XbotGo or YouTube Live URL, and click **Publish Live Now**.
5. **Customer Sync, Live & Video Playback**
   - [ ] On `/account`, verify `"Your game is now live!"` banner and `WATCH LIVE →` button appear.
   - [ ] Open `/live` (logged out: restricted URL hidden; logged in as booking owner: player/link accessible).
   - [ ] End stream in `/admin/live` → confirm live banner disappears from `/account` and `/live`.
   - [ ] *(After Razorpay test payment or admin manual payment)* Open booking detail → click delivered video → confirm playback in `/watch`.
   - [ ] Log out → confirm `/account` and `/book` redirect to `/login`.

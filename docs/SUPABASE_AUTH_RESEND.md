# SportsAlgo Authentication: Resend SMTP & Supabase Email Templates

## 1. Resend SMTP Configuration (Supabase Dashboard)

Configure these values in **Supabase Dashboard → Authentication → SMTP Settings** (never store the Resend API key in frontend code, `.env.example`, or Git):

| Setting | Production (after `sportsalgo.in` DNS verified) | Restricted Dev Testing |
| --- | --- | --- |
| **Sender email** | `admin@sportsalgo.in` | `onboarding@resend.dev` (or Supabase default) |
| **Sender name** | `SportsAlgo` | `SportsAlgo (Dev)` |
| **SMTP Host** | `smtp.resend.com` | `smtp.resend.com` |
| **SMTP Port** | `465` | `465` |
| **SMTP Username** | `resend` | `resend` |
| **SMTP Password** | `<Resend API Key>` | `<Resend API Key>` |

> Until `sportsalgo.in` DNS records (SPF, DKIM, DMARC) are verified in Resend, arbitrary customer email delivery is restricted. Switching the sender to `admin@sportsalgo.in` in Supabase Dashboard requires **zero application code changes**.

## 2. Supabase URL Configuration

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `https://sportsalgo-website-site.vercel.app` (staging/preview)
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/login?mode=reset`
  - `https://sportsalgo-website-site.vercel.app/auth/callback`
  - `https://sportsalgo-website-site.vercel.app/login?mode=reset`

## 3. Branded Authentication Email Templates

Configure in **Supabase Dashboard → Authentication → Email Templates**. Both **Confirm Sign Up** and **Magic Link** include `{{ .Token }}` for 6-digit code entry in `/login`.

### Confirm Sign Up
- **Subject**: `Confirm your SportsAlgo account`
- **Body**:
```html
<div style="font-family:Inter,Arial,sans-serif;background:#0A0A0D;color:#FFFFFF;padding:32px 24px;border-radius:16px;max-width:520px;margin:0 auto">
  <div style="font-size:12px;letter-spacing:0.18em;color:#C41E1E;font-weight:700">SPORTSALGO</div>
  <h2 style="margin:12px 0 8px;font-size:24px;color:#FFFFFF">Confirm your email address</h2>
  <p style="margin:0 0 20px;color:#B4B4BC;line-height:1.6">Enter this 6-digit verification code on the sign-up screen to activate your SportsAlgo account:</p>
  <div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.24em;padding:16px 20px;background:#111116;border:1px solid rgba(255,255,255,0.14);border-radius:12px;text-align:center;color:#FFFFFF">{{ .Token }}</div>
  <p style="margin:20px 0 12px;color:#B4B4BC;font-size:14px">Or confirm directly using the button below:</p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 22px;background:#C41E1E;color:#FFFFFF;text-decoration:none;border-radius:999px;font-weight:600;font-size:13px">Confirm Account</a>
</div>
```

### Magic Link / Email OTP
- **Subject**: `Your SportsAlgo verification code`
- **Body**:
```html
<div style="font-family:Inter,Arial,sans-serif;background:#0A0A0D;color:#FFFFFF;padding:32px 24px;border-radius:16px;max-width:520px;margin:0 auto">
  <div style="font-size:12px;letter-spacing:0.18em;color:#C41E1E;font-weight:700">SPORTSALGO</div>
  <h2 style="margin:12px 0 8px;font-size:24px;color:#FFFFFF">Your 6-digit sign-in code</h2>
  <p style="margin:0 0 20px;color:#B4B4BC;line-height:1.6">Use the code below to sign in to your SportsAlgo account:</p>
  <div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.24em;padding:16px 20px;background:#111116;border:1px solid rgba(255,255,255,0.14);border-radius:12px;text-align:center;color:#FFFFFF">{{ .Token }}</div>
  <p style="margin:20px 0 0;color:#9A9AA3;font-size:12px">If you did not request this code, you can safely ignore this email.</p>
</div>
```

### Reset Password
- **Subject**: `Reset your SportsAlgo password`
- **Body**:
```html
<div style="font-family:Inter,Arial,sans-serif;background:#0A0A0D;color:#FFFFFF;padding:32px 24px;border-radius:16px;max-width:520px;margin:0 auto">
  <div style="font-size:12px;letter-spacing:0.18em;color:#C41E1E;font-weight:700">SPORTSALGO</div>
  <h2 style="margin:12px 0 8px;font-size:24px;color:#FFFFFF">Reset your password</h2>
  <p style="margin:0 0 20px;color:#B4B4BC;line-height:1.6">Click the button below to choose a new password for your SportsAlgo account:</p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 22px;background:#C41E1E;color:#FFFFFF;text-decoration:none;border-radius:999px;font-weight:600;font-size:13px">Reset Password</a>
  <p style="margin:20px 0 0;color:#9A9AA3;font-size:12px">This link expires automatically. If you did not request a reset, ignore this email.</p>
</div>
```

### Confirm Email Change
- **Subject**: `Confirm your new SportsAlgo email`
- **Body**:
```html
<div style="font-family:Inter,Arial,sans-serif;background:#0A0A0D;color:#FFFFFF;padding:32px 24px;border-radius:16px;max-width:520px;margin:0 auto">
  <div style="font-size:12px;letter-spacing:0.18em;color:#C41E1E;font-weight:700">SPORTSALGO</div>
  <h2 style="margin:12px 0 8px;font-size:24px;color:#FFFFFF">Confirm email address change</h2>
  <p style="margin:0 0 20px;color:#B4B4BC;line-height:1.6">Click below to confirm updating your SportsAlgo sign-in email:</p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 22px;background:#C41E1E;color:#FFFFFF;text-decoration:none;border-radius:999px;font-weight:600;font-size:13px">Confirm Email Change</a>
</div>
```

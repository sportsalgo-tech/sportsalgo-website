# SportsAlgo Admin PWA — VAPID Push Setup Guide

## 1. Generate VAPID Keys (Run Once)
```bash
npx web-push generate-vapid-keys
```
Do **not** regenerate keys once administrators have subscribed; changing `VAPID_PUBLIC_KEY` invalidates existing browser subscriptions.

## 2. Environment Variables
| Variable | Scope | Example / Notes |
| --- | --- | --- |
| `PUSH_NOTIFICATIONS_ENABLED` | Server | `true` (set `false` to disable without code changes) |
| `VAPID_PUBLIC_KEY` | Server (returned by `/api/admin/push/public-key`) | Base64URL public key |
| `VAPID_PRIVATE_KEY` | **Server-only (NEVER expose)** | Base64URL private key |
| `VAPID_SUBJECT` | Server | `mailto:admin@sportsalgo.in` |
| `PUSH_DISPATCH_SECRET` | **Server-only (NEVER expose)** | Random 32+ byte secret for `POST /api/admin/push/dispatch` |

## 3. Admin PWA Installation & Activation
- **Android Chrome:** Open `/admin/` → Install app (or Chrome menu → *Add to Home screen*) → Sign in → **Settings** → **Enable Notifications**.
- **iPhone / iPad (iOS 16.4+):** Open `/admin/` in Safari → Share → **Add to Home Screen** → Launch from Home Screen → Sign in → **Settings** → **Enable Notifications**.
- **Desktop Chrome / Edge:** Open `/admin/` → Sign in → **Settings** → **Enable Notifications** (or install PWA via address bar).
- **Important:** Preview (`*.vercel.app`) and Production (`sportsalgo.in`) are separate origins and require separate device subscriptions.

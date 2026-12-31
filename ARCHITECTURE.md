# SportsAlgo: System Architecture

> How every part of the SportsAlgo website connects: browsers, Vercel, Supabase, Razorpay, Resend, Google, video and push providers. Based on the code as of 31 Dec 2026.
> For the step-by-step business flows see [workflow.md](workflow.md).

---

## 1. The complete system at a glance

![SportsAlgo system architecture, including the Razorpay payment flow](docs/diagrams/system-architecture.svg)

*Full-size image: [docs/diagrams/system-architecture.svg](docs/diagrams/system-architecture.svg). Band 4 at the bottom is the Razorpay payment flow, step by step. The Mermaid version below shows the same system as text.*

```mermaid
flowchart TB
    %% ---------- Users ----------
    subgraph USERS["People"]
        V["Visitor (browser)"]
        C["Customer (browser)"]
        AD["Admin (phone / laptop)"]
    end

    %% ---------- Vercel ----------
    subgraph VERCEL["Vercel: sportsalgo.in"]
        direction TB
        subgraph CDN["Static CDN: site/"]
            PUB["Public pages *.dc.html + index.html"]
            LIB["account.js (SA library), maps.js, reel.js, support.js, social-config.js, site-config.js"]
            PWA["Admin PWA /admin/: React bundle + manifest + sw.js"]
            LEG["Full admin portal /admin-v4"]
        end
        RW["vercel.json rewrites: pretty URLs to files and functions"]
        subgraph FN["6 Serverless functions (Node)"]
            F1["api/public.js: pricing, live, contact"]
            F2["api/customer.js: me, bookings, videos, redeem"]
            F3["api/payments.js: pay, pay-verify"]
            F4["api/razorpay-webhook.js"]
            F5["api/admin.js: full portal"]
            F6["api/admin-console.ts: Admin PWA API + push"]
        end
        SH["server/: shared logic: core.js, emails, pricing, media, push, operations"]
    end

    %% ---------- Supabase ----------
    subgraph SUPA["Supabase"]
        AUTH["Supabase Auth: Google OAuth, email+password, email OTP, reset"]
        DB[("Postgres: 18 tables, RLS on, triggers + RPCs")]
    end

    %% ---------- Third parties ----------
    subgraph EXT["Third-party services"]
        GOO["Google: OAuth + Maps / Places API"]
        RZP["Razorpay: Orders, Checkout, Webhooks"]
        RES["Resend: transactional email API + SMTP for login emails"]
        YT["YouTube / Bunny Stream: video hosting"]
        LIVEP["XbotGo / YouTube Live / Pixellot: live streams"]
        WPUSH["Web Push services: Google FCM / Apple / Mozilla"]
    end

    V --> PUB
    C --> PUB
    C --> LIB
    AD --> PWA
    AD --> LEG
    PUB --> RW
    LIB -- "fetch /api/* + Bearer token" --> RW
    PWA -- "fetch /api/admin/* + Bearer token" --> RW
    LEG -- "fetch /api/admin" --> RW
    RW --> FN
    FN --> SH
    SH -- "secret key (service role)" --> DB
    SH -- "verify user token" --> AUTH
    LIB -- "sign-in (publishable key)" --> AUTH
    PWA -- "sign-in via SA library" --> AUTH
    AUTH -- "OAuth" --> GOO
    AUTH -- "login emails via SMTP" --> RES
    LIB -- "Maps / Places (browser key)" --> GOO
    SH -- "create order, fetch payment" --> RZP
    C -- "Checkout popup" --> RZP
    RZP -- "webhook order.paid" --> F4
    SH -- "send email" --> RES
    SH -- "signed embed links" --> YT
    C -- "plays video / stream" --> YT
    C -- "plays stream" --> LIVEP
    SH -- "VAPID web push" --> WPUSH
    WPUSH -- "notification" --> AD
```

---

## 2. Layers

| Layer | Technology | Lives in | Responsibility |
|---|---|---|---|
| **Presentation: public** | Hand-built HTML components (`.dc.html`) rendered by a tiny runtime (`support.js`), vanilla JS | `source/` (edited) and `site/` (built) | Marketing pages, booking form, account, watch, live, login |
| **Client library** | `site/account.js` (`window.SA`) + Supabase JS v2 | `site/` | Session, safe redirects, API calls with 12 s timeout, booking de-duplication, Razorpay Checkout, live price loading |
| **Presentation: admin** | React 18, React Router 6, TanStack Query 5, Tailwind, Vite, TypeScript | `src/` → `site/admin/` | Admin PWA |
| **Edge / routing** | Vercel CDN + `vercel.json` | root | Rewrites, security headers, caching, CSP for `/admin/` |
| **API** | Vercel Node serverless functions | `api/` (routers), `server/` (logic) | Auth check, validation, business rules, integrations |
| **Data** | Supabase Postgres + Auth | `supabase/` (SQL) | Storage, row security, atomic money and code rules |
| **Integrations** | Razorpay, Resend, Google, YouTube/Bunny, live providers, Web Push | — | Payments, email, sign-in, maps, video, notifications |

---

## 3. Request routing: from URL to code

Vercel's Hobby plan allows max **12 functions**. The project uses **6**, by grouping endpoints behind routers.

```mermaid
flowchart LR
    subgraph URLS["Public URL"]
        u1["/api/pricing, /api/live, /api/contact"]
        u2["/api/me, /api/bookings, /api/videos, /api/redeem"]
        u3["/api/pay, /api/pay-verify"]
        u4["/api/razorpay-webhook"]
        u5["/api/admin"]
        u6["/api/admin/{health, snapshot, dashboard, bookings, events, enquiries, videos, live, email-templates, pricing, auth/verify, push/*}"]
    end
    subgraph FUNCS["Function and handler"]
        f1["api/public.js, then server/v4/{pricing,live,contact}.js"]
        f2["api/customer.js, then server/v4/{me,bookings,videos,redeem}.js"]
        f3["api/payments.js, then server/v4/{pay,pay-verify}.js"]
        f4["api/razorpay-webhook.js, then server/v4/razorpay-webhook.js"]
        f5["api/admin.js, then server/v4/admin.js"]
        f6["api/admin-console.ts, then server/admin/*.ts"]
    end
    u1 -- "rewrite ?route=" --> f1
    u2 -- "rewrite ?route=" --> f2
    u3 -- "rewrite ?route=" --> f3
    u4 --> f4
    u5 --> f5
    u6 -- "rewrite ?route=" --> f6
```

Page rewrites map, for example, `/book` → `/Book.dc.html`, `/admin/anything` → `/admin/index.html` (the React app handles its own routes), and `/auth/callback` → `/callback.html`.

---

## 4. Server module structure

```mermaid
flowchart TB
    subgraph CJS["server/v4 (CommonJS)"]
        CORE["_lib/core.js: env, db(), getUser, requireAdmin, sendEmail, Razorpay helpers, markPaid, afterPaid, videoAccess, embeds"]
        EM["_lib/emails.js: 11 templates"]
        ET["_lib/emailTemplates.js: overrides, 60s cache"]
        PR["_lib/pricing.js: rates, 30s cache, partner grounds, estimate"]
        MD["_lib/media.js: URL validation, live window, audit log"]
        PS["_lib/push.js: VAPID, subscriptions, outbox dispatcher"]
        H1["me.js, bookings.js, videos.js, redeem.js"]
        H2["pay.js, pay-verify.js, razorpay-webhook.js"]
        H3["live.js, contact.js, pricing.js"]
        H4["admin.js (full portal views + actions)"]
    end
    subgraph TS["server/admin + friends (TypeScript, ESM)"]
        AA["auth/admin.ts: requireAdmin bridge to core.js"]
        OPS["integrations/operations.ts: DB rows to Admin PWA records, quote / follow-up rules"]
        SVC["services/operationsService.ts: dashboard metrics"]
        VAL["validation/schemas.ts: Zod"]
        AH["admin/*.ts: 12 handlers"]
    end
    H1 --> CORE
    H2 --> CORE
    H3 --> CORE
    H4 --> CORE
    CORE --> EM
    CORE --> ET
    H1 --> PR
    H3 --> PR
    H1 --> MD
    H1 --> PS
    AH --> AA
    AH --> OPS
    AH --> SVC
    AH --> VAL
    AH --> MD
    AH --> PS
    AH --> PR
    AA -- "createRequire" --> CORE
    OPS -- "createRequire" --> CORE
```

> The TypeScript admin functions load the CommonJS `core.js` at runtime via `createRequire`. Vercel's file tracer can't follow that, so `vercel.json → functions → includeFiles` explicitly bundles `server/**`, `src/types/**`, `node_modules/@supabase/**` and `node_modules/iceberg-js/**` with them.

---

## 5. Security architecture

```mermaid
flowchart TB
    B[Browser] -->|"1 HTTPS only (Vercel)"| E[Vercel edge]
    E -->|"2 Security headers: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, CSP on /admin/"| F[Function]
    F -->|"3 Bearer token verified with Supabase Auth on every request"| A{Who?}
    A -->|customer| CUS["4 Queries always filtered by user_id = caller"]
    A -->|admin| ADM["4 profiles.is_admin required (requireAdmin)"]
    CUS --> DB[(Postgres)]
    ADM --> DB
    DB -->|"5 RLS on all tables, anon/authenticated have NO grants, only service role key"| OK[Data]
    DB -->|"6 Triggers enforce money rules: no overpayment, valid status"| OK
```

| Concern | How it's handled |
|---|---|
| **Secrets** | Secret Supabase key, Razorpay secret, Resend key and VAPID private key exist only in Vercel env vars. The build step **checks that no secret reaches `site/`**. Browser only gets the *publishable* Supabase key and the Google Maps browser key |
| **Direct database access from the browser** | Blocked: RLS on, all table grants revoked from `anon`/`authenticated` |
| **Price tampering** | Amounts are always calculated on the server (`payable()`, video price). Razorpay order amount and currency are re-checked. On confirmation the payment is **re-fetched from Razorpay** and must be `captured`, INR, the same amount and the same order |
| **Forged payment callbacks** | Checkout signature HMAC-SHA256 with the key secret; webhook signature HMAC-SHA256 with the webhook secret; timing-safe compare |
| **Double payments / race conditions** | `markPaid` updates only `where status <> 'paid'`; DB trigger locks the booking row (`FOR UPDATE`) and refuses overpayment; unique `razorpay_order_id` and `razorpay_payment_id` |
| **Double bookings from double-click** | `requestId` UUID + unique index `(user_id, request_id)` |
| **Spam** | Contact honeypot; max 8 bookings / user / 24 h |
| **Open redirects** | `sanitizeRedirect` allows only known internal paths |
| **Admin concurrency** | Optimistic locking (`expectedStatus`, `updated_at`, `follow_up` must match) gives a 409 conflict |
| **Unsafe URLs** (live, thumbnails, push endpoints) | HTTPS only; private/local hosts refused; push endpoints only on approved push-service hosts |
| **Private notes** | `internal_note` stripped from every customer response |
| **Search engines** | `noindex` on account, watch and admin pages |
| **Admin PWA** | Strict CSP (`script-src 'self'`, `connect-src 'self' https://*.supabase.co`); service worker never caches API/auth/personal data |

---

## 6. Data model (simplified ER diagram)

![SportsAlgo Supabase database: 18 tables, relationships, triggers and security](docs/diagrams/supabase-database.svg)

*Full-size image: [docs/diagrams/supabase-database.svg](docs/diagrams/supabase-database.svg). It shows every table with its main columns, the foreign keys, the triggers that run inside the database, and how `bookings.status` moves.*

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "creates (trigger)"
    PROFILES ||--o{ BOOKINGS : places
    PROFILES ||--o{ PAYMENTS : makes
    BOOKINGS ||--o{ PAYMENTS : "paid by"
    BOOKINGS ||--o{ VIDEOS : "delivers"
    BOOKINGS ||--o{ LIVE_STREAMS : "streamed as"
    BOOKINGS ||--o{ EVENTS : "may create"
    EVENTS ||--o{ ACCESS_CODES : has
    EVENTS ||--o{ EVENT_MEMBERS : has
    PROFILES ||--o{ EVENT_MEMBERS : joins
    EVENTS ||--o{ VIDEOS : contains
    EVENTS ||--o{ LIVE_STREAMS : "streamed as"
    VIDEOS ||--o{ VIDEO_ENTITLEMENTS : "granted via"
    PROFILES ||--o{ VIDEO_ENTITLEMENTS : receives
    VIDEOS ||--o{ VIDEO_PURCHASES : "bought via"
    PAYMENTS ||--o| VIDEO_PURCHASES : "records"
    LIVE_STREAMS ||--o{ LIVE_NOTIFICATIONS : triggers
    PROFILES ||--o{ LIVE_NOTIFICATIONS : sees
    PROFILES ||--o{ MESSAGES : "may send"
    PROFILES ||--o{ ADMIN_PUSH_SUBSCRIPTIONS : "admin devices"
    BOOKINGS ||--o{ NOTIFICATION_EVENTS : "outbox"
    NOTIFICATION_EVENTS ||--o{ NOTIFICATION_DELIVERIES : "per device"
    ADMIN_PUSH_SUBSCRIPTIONS ||--o{ NOTIFICATION_DELIVERIES : receives
    PROFILES ||--o{ ADMIN_AUDIT_LOGS : "admin actions"

    BOOKINGS {
        uuid id
        text ref
        text kind "team | event"
        text status "requested..completed|cancelled"
        int estimated_total
        int total_amount
        int advance_amount
        int amount_paid
    }
    PAYMENTS {
        uuid id
        text purpose "advance|full|balance|video"
        int amount "rupees"
        text status "created|paid|failed"
        text razorpay_order_id
        text razorpay_payment_id
    }
```

Standalone tables: `pricing_settings` (one row), `email_templates` (overrides).

---

## 7. Money flow architecture

```mermaid
flowchart LR
    subgraph IN["Ways money is recorded"]
        O1["Razorpay Checkout, then /api/pay-verify"]
        O2["Razorpay webhook order.paid / payment.captured"]
        O3["Admin /admin-v4 Record payment (cash / UPI / bank)"]
    end
    O1 --> MP["markPaid(): re-fetch from Razorpay, captured + amount + INR + order match"]
    O2 --> MP
    MP --> UPD["UPDATE payments SET status=paid WHERE status != paid"]
    O3 --> INS["INSERT payments status=paid id manual-..."]
    UPD --> TRG{{"DB trigger apply_receipt"}}
    INS --> TRG
    TRG -->|booking| BK["bookings.amount_paid += amount, status advances, overpayment refused"]
    TRG -->|video| VP["video_purchases row"]
    BK --> AP["afterPaid(): receipt + admin email (+ video-ready if completed)"]
    VP --> AP
```

---

## 8. Notification architecture

| Channel | Who receives | Mechanism | Reliability |
|---|---|---|---|
| Email (Resend REST API) | Customers + admin inbox | `sendEmail()` called inline by handlers | Single attempt, failure logged |
| Login emails (Supabase SMTP via Resend) | Customers / admins | Supabase Auth | Managed by Supabase |
| Web push (VAPID) | Admin devices | DB **outbox** (`notification_events`) → dispatcher with lease + `SKIP LOCKED` → `notification_deliveries` | Exactly-once claiming, 5 attempts with back-off, but retries only run when the dispatcher is invoked (no cron) |
| In-app live banner | Customer owning a booking | `live_notifications` rows read by `/api/me` | Shown while the stream is live |
| WhatsApp | Anyone | `wa.me` click-to-chat links only | Manual |

---

## 9. Deployment topology

```mermaid
flowchart TB
    DEV["Developer laptop: npm run dev (Vite :3000 + dev API middleware + .env.local)"] -->|git push| GH["GitHub: sportsalgo-tech/sportsalgo-website"]
    GH -->|"auto build (main to Production, other branches to Preview)"| VB["Vercel build: npm run build = build.py + tsc + vite build + verify"]
    VB --> PROD["Production: sportsalgo.in"]
    VB --> PREV["Preview URLs per branch"]
    PROD --> SB[("Supabase project (shared)")]
    PREV --> SB
    DNS["Domain DNS: A/CNAME to Vercel, Resend DKIM/SPF/DMARC records"] --> PROD
```

> ⚠️ Preview and Production currently point at the **same Supabase project** unless you give Preview different env values. Test bookings made on a preview URL go into the real database.

---

## 10. Tech stack summary

| Area | Choice |
|---|---|
| Hosting / CDN / functions | Vercel (Node 18+ functions, Hobby plan compatible: 6 of 12 functions) |
| Database + Auth | Supabase (Postgres 15, Auth with Google, email/password, email OTP) |
| Admin app | React 18, TypeScript 5, Vite 5, Tailwind 3, TanStack Query 5, React Router 6, Zod, lucide icons |
| Public site | Static HTML + vanilla JS + Supabase JS v2 (vendored) |
| Payments | Razorpay Orders API + Checkout.js + Webhooks |
| Email | Resend (REST + SMTP) |
| Maps | Google Maps JavaScript API + Places API (New) |
| Video | YouTube (privacy-enhanced embeds), Bunny Stream (token-signed) |
| Live | XbotGo, YouTube Live, Pixellot, other HTTPS players |
| Push | Web Push (`web-push` library, VAPID) |
| Testing | Vitest + Testing Library + jsdom; PGlite (in-memory Postgres) for DB lifecycle tests; Playwright-core browser smoke test |
| Build | Python 3 (`tools/build.py`) + Node (`tools/build-all.mjs`) |

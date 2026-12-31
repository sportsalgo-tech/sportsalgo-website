# SportsAlgo Website: Complete Workflow

> **What this document is:** a walkthrough of the whole SportsAlgo website, built from the code in this repository (branch `feature/final-production-validation`, the same code as `main`, as of 31 Dec 2026). It explains what every page, button, endpoint, database table and automatic process does, who controls it, and what happens or doesn't happen at each step.
>
> Companion documents:
> - [ARCHITECTURE.md](ARCHITECTURE.md): system architecture diagrams
> - [DEPLOYMENT_READINESS.md](DEPLOYMENT_READINESS.md): is it ready for sportsalgo.in?
> - [razorpay.md](razorpay.md): everything about payments and what's left to switch on
>
> Diagrams are written in **Mermaid**. They render automatically on GitHub and in VS Code (with a Mermaid preview extension).

---

## Table of contents

1. [What SportsAlgo is and why this website exists](#1-what-sportsalgo-is-and-why-this-website-exists)
2. [The four faces of the system](#2-the-four-faces-of-the-system)
3. [Who controls what (roles and permissions)](#3-who-controls-what-roles-and-permissions)
4. [Site map: every URL](#4-site-map-every-url)
5. [The big picture: a customer's journey end to end](#5-the-big-picture-a-customers-journey-end-to-end)
6. [Public website: page-by-page walkthrough](#6-public-website-page-by-page-walkthrough)
7. [Sign-in and accounts](#7-sign-in-and-accounts)
8. [Booking flow (team match and event)](#8-booking-flow-team-match-and-event)
9. [How the price estimate is calculated](#9-how-the-price-estimate-is-calculated)
10. [Booking lifecycle (statuses) and who moves them](#10-booking-lifecycle-statuses-and-who-moves-them)
11. [Payment flow](#11-payment-flow)
12. [Customer account area (/account)](#12-customer-account-area-account)
13. [Video delivery and who can watch what](#13-video-delivery-and-who-can-watch-what)
14. [Events and access codes](#14-events-and-access-codes)
15. [Live streaming](#15-live-streaming)
16. [Contact form and enquiries](#16-contact-form-and-enquiries)
17. [Every email the system sends](#17-every-email-the-system-sends)
18. [Admin PWA (/admin/): page-by-page](#18-admin-pwa-admin-page-by-page)
19. [Full admin portal (/admin-v4)](#19-full-admin-portal-admin-v4)
20. [Admin push notifications](#20-admin-push-notifications)
21. [Pricing control](#21-pricing-control)
22. [Email template control](#22-email-template-control)
23. [API endpoint reference (every endpoint)](#23-api-endpoint-reference-every-endpoint)
24. [Database reference (every table)](#24-database-reference-every-table)
25. [Things that happen automatically](#25-things-that-happen-automatically)
26. [What the system does NOT do](#26-what-the-system-does-not-do)
27. [How the site is built and deployed](#27-how-the-site-is-built-and-deployed)
28. [Environment variables (every setting)](#28-environment-variables-every-setting)
29. [Repository map (where everything lives)](#29-repository-map-where-everything-lives)
30. [Glossary](#30-glossary)

---

## 1. What SportsAlgo is and why this website exists

SportsAlgo films grassroots sports matches in Delhi NCR (football, cricket, racquet sports and more) and delivers **4K match coverage, highlights and live streams** to teams, schools, academies and event organisers.

The website exists to replace manual WhatsApp-and-spreadsheet work with one connected system:

| Business need | What the website does |
|---|---|
| Customers find out what SportsAlgo offers | Public marketing pages (home, services, process, about, FAQ) |
| Customers request a match to be filmed | Online **booking request** with an instant price estimate |
| SportsAlgo confirms a price | Admin sends a **quote**, and the customer is emailed |
| Customers pay | Online **Razorpay** payment (advance, then balance), or cash/UPI recorded by admin |
| Customers get their footage | Videos appear in the customer's **account**, unlocked once fully paid |
| Leagues and schools share footage with many players | **Events + access codes**: players enter a code and get the event's videos |
| Fans/parents watch matches live | **Live streaming** page with access control |
| SportsAlgo team runs operations from a phone | **Admin PWA**: an installable app with push notifications for new bookings |

---

## 2. The four faces of the system

```mermaid
flowchart LR
    subgraph PUBLIC["1 Public website (anyone)"]
        P1[Home / Services / Process / About / FAQ]
        P2[Contact form]
        P3[Live page - discovery]
        P4[Policies: Terms, Privacy, Refund, Service]
    end
    subgraph CUSTOMER["2 Customer area (signed-in)"]
        C1[Login / Sign up]
        C2[Book a match or event]
        C3[My Account: bookings, payments, videos, codes, profile]
        C4[Watch a video]
    end
    subgraph ADMINPWA["3 Admin PWA /admin/ (admins only)"]
        A1[Dashboard, Bookings, Calendar]
        A2[Video Delivery, Live Streaming]
        A3[Events, Enquiries, Payments]
        A4[Pricing, Email Templates, Settings + Push]
    end
    subgraph ADMINV4["4 Full admin portal /admin-v4 (admins only)"]
        F1[Quote / remind / mark played / cancel]
        F2[Record cash or UPI payment]
        F3[Events + access codes + event videos]
    end
    PUBLIC --> CUSTOMER
    CUSTOMER -->|booking + payments| DB[(Supabase database)]
    ADMINPWA --> DB
    ADMINV4 --> DB
```

| Face | URL | Built with | Who uses it | Installable app? |
|---|---|---|---|---|
| Public website | `/`, `/services`, `/book`, … | Static HTML pages (`source/*.dc.html`, compiled by `tools/build.py`) | Everyone | **No.** A normal responsive website (no manifest or service worker) |
| Customer area | `/login`, `/account`, `/book`, `/watch` | Same static pages + `site/account.js` (the shared "SA" library) | Signed-in customers | No |
| **Admin PWA** | `/admin/` | React 18 + Vite + TypeScript + Tailwind (`src/`) | Approved admins | **Yes.** Has a manifest, a service worker scoped to `/admin/`, and an install prompt |
| Full admin portal | `/admin-v4` | Static page `source/Admin.dc.html` | Approved admins | No |

> **Why two admin screens?** The **Admin PWA** is the modern, mobile-first daily tool: see everything, quote, follow up, deliver videos, run live streams, change prices and edit emails. Some money-and-lifecycle actions still live only in the **full portal `/admin-v4`**: recording cash payments, marking a match played, sending reminders, cancelling paid bookings, events and access codes. The PWA links to it with **"Manage quote, payments and match status"**. Both screens use the same database and the same admin check.

---

## 3. Who controls what (roles and permissions)

| Role | How you become one | What they can do | What they **cannot** do |
|---|---|---|---|
| **Visitor** (not signed in) | Anyone opening the site | Read all public pages, see prices, send the contact form, see the **list** of live and scheduled streams | Book, pay, watch videos, watch live playback |
| **Customer** | Sign in (Google, email + password, or email code), then complete their profile (name, email, mobile) | Book matches/events, pay, see their own bookings, receipts and videos, redeem access codes, watch live streams they're allowed to, edit their profile | See anyone else's data, change prices, change booking status |
| **Event member** | A customer who enters a valid **access code** | Watch that event's videos (free ones immediately; paid ones after buying) | Anything about other events |
| **Admin** | `profiles.is_admin = true`. Set **automatically** when an allowlisted email signs in (see below) | Everything in the Admin PWA and `/admin-v4`: quotes, statuses, payments recorded, videos, live streams, events, codes, pricing, email templates, push notifications. Admins can also watch every live stream | Bypass the payment trigger rules (overpaying a booking is blocked even for admins) |
| **System** (database triggers, webhooks) | Automatic | Settle payments onto bookings, queue push notifications, create profiles for new sign-ins | — |

### How admin access is decided

```mermaid
flowchart TD
    S[Person signs in] --> T{Has Supabase session token?}
    T -- no --> X1[401: Please sign in]
    T -- yes --> U[Server checks the token with Supabase]
    U --> AL{Email in admin allowlist AND email confirmed AND signed in with Google?}
    AL -- yes --> PROMOTE[profiles.is_admin set to true automatically]
    AL -- no --> KEEP[is_admin stays as stored]
    PROMOTE --> CHK{profiles.is_admin = true?}
    KEEP --> CHK
    CHK -- yes --> OK[Admin endpoints allowed]
    CHK -- no --> X2[403: This page is for SportsAlgo admins]
```

- **Allowlist source:** env var `ADMIN_ALLOWED_EMAILS` (comma-separated) if set. Otherwise the built-in default list of 3 Gmail addresses in `server/v4/_lib/core.js`. The database trigger `handle_new_user` (in `supabase/updated_schema.sql`) has the same 3 addresses hard-coded.
- **Google is the reliable path for admins.** The server auto-promotes only users with a verified Google identity. The Admin PWA login screen only offers Google.
- **Removing an admin:** taking an email off the allowlist does **not** remove `is_admin` from a profile that already has it. You must also set `profiles.is_admin = false` in Supabase.

---

## 4. Site map: every URL

Pretty URLs are mapped to files by `vercel.json → rewrites`.

| URL | File served | Login needed? | Purpose |
|---|---|---|---|
| `/` | `site/index.html` (copy of Main) | No | Home page |
| `/home` | `Main.dc.html` | No | Home (alias) |
| `/services` | `Services.dc.html` | No | Packages and prices |
| `/process` | `Process.dc.html` | No | "Four steps": how booking works |
| `/about` | `About.dc.html` | No | About SportsAlgo |
| `/faq` | `FAQ.dc.html` | No | Questions and answers |
| `/contact` | `Contact.dc.html` | No | Contact form + WhatsApp/phone/email |
| `/connect` | `Connect.dc.html` | No | **QR landing hub**: social links + "Continue to Website" |
| `/live` | `Live.dc.html` | No to browse; **yes** to play | Live and scheduled streams |
| `/privacy` `/terms` `/refund` `/service-policy` | `Privacy` / `Terms` / `Refund` / `ServicePolicy` `.dc.html` | No | Legal pages (also needed for Razorpay KYC) |
| `/login` | `Login.dc.html` | — | Sign in, sign up, email code, forgot/reset password, finish profile |
| `/auth/callback` | `callback.html` | — | Where Google / email links return after sign-in |
| `/book` | `Book.dc.html` | **Yes** (profile complete) | Booking request form |
| `/account` | `Account.dc.html` | **Yes** | Customer dashboard (`noindex`) |
| `/watch?id=…` | `Watch.dc.html` | **Yes** | Video player (`noindex`) |
| `/admin/…` | `site/admin/index.html` (React app) | **Admin** | Admin PWA (`noindex`, strict CSP) |
| `/admin-v4` | `Admin.dc.html` | **Admin** | Full admin portal (`noindex`) |

**Protected routes** (in `site/account.js`, `PROTECTED_ROUTES`): `/book`, `/account`, `/watch`, `/admin-v4`. On these pages, if you're not signed in or your profile is incomplete, you're sent to `/login?redirect=<where you were>`. After sign-in you come back. The redirect is sanitised so it can only point at known SportsAlgo pages (no open-redirect attacks).

---

## 5. The big picture: a customer's journey end to end

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant W as Website
    participant API as API (Vercel functions)
    participant DB as Supabase DB
    participant R as Razorpay
    participant E as Resend (email)
    actor A as Admin

    C->>W: Opens sportsalgo.in, browses services and prices
    C->>W: Clicks Book, gets sent to /login
    C->>W: Signs in (Google / email) and completes profile
    C->>W: Fills booking form and sees an estimate
    W->>API: POST /api/bookings
    API->>DB: insert booking (status requested)
    DB-->>DB: trigger queues push notification
    API->>E: Email "Booking received" to customer + "New booking" to admin inbox
    API-->>A: Push notification on admin phones (Admin PWA)
    A->>API: Admin PWA: enters final quote (total + advance)
    API->>DB: status awaiting_advance
    API->>E: Email "Booking confirmed - pay advance" to customer
    C->>W: /account, clicks Pay advance
    W->>API: POST /api/pay
    API->>R: Create order (server decides the amount)
    C->>R: Pays in Razorpay popup (UPI / card / netbanking)
    R-->>W: success, then POST /api/pay-verify
    R-->>API: webhook order.paid (backup path)
    API->>R: Re-fetch payment to confirm captured
    API->>DB: payment paid, trigger moves booking to booked
    API->>E: Receipt to customer + "Payment received" to admin
    Note over C,A: Match day - SportsAlgo films the match
    A->>API: /admin-v4 Mark played
    API->>DB: status awaiting_balance
    API->>E: "Balance due" email
    A->>API: Admin PWA: Video Delivery, attach videos to booking
    C->>W: Pays balance (same payment flow)
    DB-->>DB: trigger moves booking to completed
    API->>E: Receipt + "Your video is ready"
    C->>W: /account Videos, then /watch (full video unlocked)
```

---

## 6. Public website: page-by-page walkthrough

Every public page shares the **Nav** (top bar) and **Footer** components (`source/Nav.dc.html`, `source/Footer.dc.html`), the **light/dark theme toggle** (saved in `localStorage` key `sa-theme`) and the **live price loader**. Any element with `data-sa-price="coverageOff"` and similar gets its number filled in from `/api/pricing`, so prices on the site always match what the admin set.

### 6.1 Home: `/` (`source/Main.dc.html`)
- **Intro animation**, then the hero headline over a **background match video**. Clips are listed in `site-config.js` (REEL) and played by `site/reel.js`. In light mode a pale wash and a contrast filter keep the text readable.
- "Delhi NCR · All Team Sports" pill, **Book** call-to-action, **WhatsApp** button (`wa.me/<WHATSAPP_NUMBER>`).
- Service/price cards (live prices via `data-sa-price`), the **Logo Wall** ("Trusted by", `LogoWall.dc.html`) and thin "window" clips between sections.
- **Nothing is saved** from this page. It's informational.

### 6.2 Services: `/services`
Packages with live prices:

| Package | Off-peak / hr | Peak / hr | (defaults, admin-editable) |
|---|---|---|---|
| Match Coverage | ₹1,600 | ₹1,600 | |
| Coverage + Highlights | ₹1,920 | ₹2,400 | |
| Coverage + Highlights + Livestream | ₹4,000 | ₹4,000 | |

The page also shows the partner-ground discount (default **10%**) and the racquet-sports discount (**25%**).

### 6.3 Process: `/process`
"Four steps": request, then confirm/quote, then pay advance, then match filmed and delivered. Prices are live here too.

### 6.4 About, FAQ: `/about`, `/faq`
Static content. Nothing is submitted.

### 6.5 Contact: `/contact`
- Form fields: topic, name, email, phone, message, plus a hidden **honeypot** field `website` (bots fill it, people never see it).
- **Send**: `POST /api/contact`. Name and message are required, plus at least one of email or phone. The message is saved in the `messages` table and an email goes to the admin inbox (`ADMIN_EMAILS`). **No login needed.** If the visitor happens to be logged in, the message is linked to their account.
- WhatsApp, phone and email buttons come from `site/social-config.js`.

### 6.6 Connect: `/connect`
A **QR-code landing page**, for printed QR codes at grounds: "Your Game Starts…", Instagram, YouTube, "Chat with us" on WhatsApp, and **Continue to Website**, which goes to the home page.

### 6.7 Live: `/live`
See [§15](#15-live-streaming). Anyone can see **what** is live or scheduled. Signing in is needed to **play**.

### 6.8 Policies: `/terms`, `/privacy`, `/refund`, `/service-policy`
Static legal pages, linked from the footer and from the consent checkbox on the booking form. They're required for Razorpay website verification.

### 6.9 Pages a customer reaches after signing in
`/login` ([§7](#7-sign-in-and-accounts)), `/book` ([§8](#8-booking-flow-team-match-and-event)), `/account` ([§12](#12-customer-account-area-account)), `/watch` ([§13](#13-video-delivery-and-who-can-watch-what)).

---

## 7. Sign-in and accounts

All sign-in is handled by **Supabase Auth** from the browser (`site/account.js`, using `site/vendor/supabase.js`). The login session is stored in the browser under the key `sa-auth`, and the PKCE flow is used. Every API call sends `Authorization: Bearer <session token>`. The server checks that token with Supabase on **every** request (`getUser` in `core.js`).

### 7.1 The `/login` page modes

| Mode | What the person sees | What happens |
|---|---|---|
| `login` | **Continue with Google**, email + password, or "email me a code" | Google sends you through Google, then `/auth/callback`. Password: `signInWithPassword`. Code: see `otp` |
| `signup` | Name, email, password (rules enforced by `validatePassword`) | `signUpWithPassword`. Supabase sends a confirmation email (via Resend SMTP) |
| `otp` | "Enter the 6-digit code we emailed you" | `sendEmailOtp` then `verifyEmailOtp`. Must be exactly 6 digits |
| `forgot` | Enter email | `resetPasswordForEmail` sends an email link to `/login?mode=reset` |
| `reset` | New password + confirm | `updatePassword` |
| `finish` | Name, email, **mobile number** | `POST /api/me` saves the profile. Required before booking |

### 7.2 Sign-in flow

```mermaid
flowchart TD
    A[Customer clicks Book or Account] --> B{Signed in?}
    B -- no --> L["/login?redirect=/book"]
    L --> G[Continue with Google]
    L --> PW[Email + password]
    L --> OTP[Email 6-digit code]
    G --> GG[Google account chooser] --> CB["/auth/callback exchanges code for session"]
    PW --> S[Session created]
    OTP --> S
    CB --> S
    S --> ME[GET /api/me]
    ME --> NEW{First time?}
    NEW -- yes --> PROF[Server creates profiles row]
    NEW -- no --> CHK
    PROF --> CHK{Profile complete? name + valid email + phone +91...}
    CHK -- no --> FIN["/login mode finish: enter name, email, mobile, POST /api/me"]
    FIN --> BACK
    CHK -- yes --> BACK[Return to the page they came from, e.g. /book]
```

### 7.3 Profile fields (`POST /api/me`)
The customer can edit: `name` (required), `email`, `phone` (10-digit Indian numbers become `+91…`; otherwise international `+<country><number>` format), `team`, `city`, `preferred_sport`, `club_or_academy`, `customer_type`, `whatsapp_ok`.
**Never editable by the customer:** `is_admin`, `auth_email`, `verified_phone`.

### 7.4 Session safety details
- If the session expires and the server returns **401** on a protected page, the browser goes back to `/login` with the return path.
- If a **different user** signs in in another tab, open protected pages clear themselves and reload (so you never see someone else's data).
- Pages restored from the back/forward cache are reloaded.
- `/api/me` results are cached for **15 seconds** in the browser to avoid duplicate calls.

---

## 8. Booking flow (team match and event)

`/book` has **two forms**:

| Form | Who it's for | Key fields |
|---|---|---|
| **Team match** (`kind = team`) | A team booking one match | Service, sport, date, **kick-off** (with quick-pick slots), duration (hours), ground (partner grounds list **or** "Another ground" via the **Google Maps picker** with "Use my location"), team name, notes |
| **Event** (`kind = event`) | Schools, leagues, tournaments, academies (many days) | Organisation type and name, your role, event name, sports (multi-pick), venue, **list of dates with hours per day** (up to 60), notes |

Both forms show **"Booking as <name>"** with a "Not you? Log out" link and "Edit details", plus a required **consent checkbox** ("I accept the Terms…" linking to the policy pages).

### 8.1 What happens when you press Send

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant B as /book page
    participant API as POST /api/bookings
    participant DB as Supabase
    participant E as Resend
    participant P as Admin phones

    C->>B: Fill form, tick consent, Send
    B->>B: SA.book() adds a requestId (stops double-submits)
    B->>API: booking payload + Bearer token
    API->>API: Check login, profile complete, consent, dates, hours, kick-off format
    API->>DB: Count bookings by this user in last 24h (max 8)
    API->>API: Team booking: recalculate estimate on the server (never trust browser price)
    API->>DB: insert booking (status requested, ref SA-DDMM-NNNN)
    DB-->>DB: Trigger queues BOOKING_CREATED in notification_events
    API->>P: Send push to every active admin device (waits max 1.5s)
    API->>E: "New booking" to ADMIN_EMAILS + "Booking received" to customer
    API-->>B: ref SA-3112-4821
    B-->>C: "Received!" screen with ref, social links, WhatsApp shortcut
```

**Checks the server enforces** (`server/v4/bookings.js`):
- Signed in **and** profile complete (name, valid email, phone `+…`). Otherwise **403** `profile_required`.
- `consent === true`. Otherwise **400** `consent_required`.
- Team: hours between 0.5 and 24, a date, kick-off in `HH:MM`, service, sport and ground present.
- Event: 1–60 dates, each `YYYY-MM-DD` with 0.5–24 hours, plus an organisation name.
- **Max 8 bookings per user in 24 hours** (**429** after that: "Please WhatsApp us instead").
- **Duplicate protection:** the browser sends a `requestId`. If the same request arrives twice (double-click, retry), the server returns the original `ref` instead of creating a second booking.
- **Reference number:** `SA-<day><month>-<4 random digits>` in IST. If it collides, the server retries up to 4 times.

**What is saved:** service, sport, date, kick-off, hours, ground, map pin, `estimated_total` (server-calculated for team bookings), and in `details`: rate, partner ground, notes, place (lat/lng), contact snapshot (name, email, phone, team, WhatsApp opt-in) and consent time. Event bookings store organisation details and the full list of dates. **No price is final yet**: the admin quotes it.

**What does NOT happen at booking time:** no payment, no money is taken, no availability check against other bookings (the coordinator confirms availability manually).

---

## 9. How the price estimate is calculated

The estimate is calculated **twice**: in the browser (to show the customer) and again **on the server** (`server/v4/_lib/pricing.js → calculateTeamEstimate`). The server value is what's saved. **The admin's quote is the real price.** The estimate is guidance only.

```mermaid
flowchart TD
    A[Service + date + kick-off + hours + ground + sport] --> B[Load active prices from pricing_settings, cached 30s]
    B --> C[Split the booking into 30-minute blocks]
    C --> D{"Each block: Saturday/Sunday OR after 18:00?"}
    D -- yes --> PK[Peak rate x 0.5h]
    D -- no --> OF[Off-peak rate x 0.5h]
    PK --> SUM[Add up all blocks]
    OF --> SUM
    SUM --> R{"Racquet sport? badminton, pickleball, padel, tennis"}
    R -- yes --> R1[x 0.75 : 25% off]
    R -- no --> PG
    R1 --> PG{"Partner ground? GPS within ~350-450 m OR name match"}
    PG -- yes --> PG1["x (1 - partner discount %), default 10%"]
    PG -- no --> OUT
    PG1 --> OUT[Round to nearest rupee = estimated_total]
```

**Partner grounds** (hard-coded in `pricing.js`): GD Goenka (Vasant Kunj), Deep Public School (Vasant Kunj), Emerald Hills (Sector 65 Gurugram), Suraj Bhan DAV (Vasant Vihar), Guru Nanak Public School (Rajouri Garden).

**Rules worth knowing:**
- If a booking *starts* in peak time and runs past midnight, the next-day blocks stay peak.
- If date or kick-off is missing, the off-peak rate × hours is used.
- Event bookings get **no automatic estimate**. They are quoted manually.
- If the pricing table can't be read, the built-in default prices are used (the site never breaks because of pricing).

---

## 10. Booking lifecycle (statuses) and who moves them

The database column `bookings.status` has exactly 6 values. The Admin PWA shows friendlier labels.

| DB status | Admin PWA label | Meaning |
|---|---|---|
| `requested` | **New** or **Contacted** (from `follow_up`) | Customer sent the request, no price yet |
| `awaiting_advance` | **Confirmed** | Admin quoted total + advance; customer must pay |
| `booked` | **Advance paid** | Advance (or more) received, match is on |
| `awaiting_balance` | **Advance paid** | Match played; waiting for the rest |
| `completed` | **Completed** | Fully paid and done; videos unlocked |
| `cancelled` | **Cancelled** | Cancelled |

```mermaid
stateDiagram-v2
    [*] --> requested: Customer submits /book
    requested --> requested: Admin PWA sets follow-up New / Contacted
    requested --> awaiting_advance: Admin quotes (PWA or /admin-v4 Confirm)
    awaiting_advance --> awaiting_advance: Admin re-quotes (only if nothing paid)
    awaiting_advance --> booked: Payment reaches the advance amount (automatic trigger)
    booked --> completed: /admin-v4 Mark played when already fully paid
    booked --> awaiting_balance: /admin-v4 Mark played with balance still due
    awaiting_balance --> completed: Payment reaches the total (automatic trigger)
    requested --> cancelled: Admin PWA or /admin-v4 Cancel
    awaiting_advance --> cancelled: /admin-v4 Cancel
    booked --> cancelled: /admin-v4 Cancel
    awaiting_balance --> cancelled: /admin-v4 Cancel
    completed --> [*]
    cancelled --> [*]
```

**Rules the database enforces** (trigger `apply_receipt`, cannot be bypassed by any screen):
- A payment can only be applied to bookings in `awaiting_advance`, `booked` or `awaiting_balance`.
- The total paid can **never exceed** `total_amount` ("Receipt requires reconciliation").
- Reaching the advance moves `awaiting_advance` to `booked`. Reaching the exact total while `awaiting_balance` moves it to `completed` and sets `completed_at`.

**Rules the server enforces on admin edits:**
- Quote / re-quote only while `requested` or `awaiting_advance` **and** nothing has been paid yet. The advance can't exceed the total, and defaults to **50%** of the total.
- Admin PWA can only switch `New ↔ Contacted`, or cancel a still-`requested` booking. Everything else returns "Use the full admin portal for quotes, payments and match status".
- Updates use **optimistic locking** (the record must not have changed since you opened it). If two admins edit at once, the second gets "Refresh to see the latest status" (HTTP 409).

---

## 11. Payment flow

> Full details, setup and failure handling are in **[razorpay.md](razorpay.md)**.

**What can be paid** (`payable()` in `core.js`):

| Booking status | Options shown to the customer |
|---|---|
| `awaiting_advance` (nothing paid) | **Pay advance** or **Pay in full** |
| `awaiting_advance` (advance already covered) | Pay in full (remaining) |
| `booked` or `awaiting_balance` with money due | **Pay balance** |
| anything else | nothing |

Plus **video purchase** for paid event videos.

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant B as Browser (/account or /watch)
    participant API as Vercel API
    participant DB as Supabase
    participant RZ as Razorpay

    C->>B: Click Pay advance
    B->>API: POST /api/pay {ref, purpose}
    API->>DB: Load booking (must belong to this user), work out amount
    API->>DB: insert payments row (status created)
    API->>RZ: POST /v1/orders (amount in paise, INR)
    RZ-->>API: order_id
    API->>DB: save razorpay_order_id on payment
    API-->>B: key, order_id, amount, prefill
    B->>RZ: Open Razorpay Checkout popup
    C->>RZ: Pay by UPI / card / netbanking
    RZ-->>B: payment_id + signature
    B->>API: POST /api/pay-verify
    API->>API: HMAC check of signature with key secret
    API->>RZ: GET /v1/payments/{id}: must be captured, INR, same amount, same order
    API->>DB: payments.status = paid (only once)
    DB-->>DB: trigger apply_receipt updates booking amount_paid + status
    API-->>B: ok, then page shows paid
    RZ-->>API: Webhook order.paid (also arrives, no-op if already paid)
```

**Two confirmations, one result:** the browser path (`/api/pay-verify`) and the server-to-server path (`/api/razorpay-webhook`) both call the same `markPaid()`. Whichever arrives first marks the payment paid. The second sees it is already paid and does nothing. If the customer closes the tab right after paying, the webhook still confirms it.

**Offline payments:** cash, direct UPI or bank transfer are recorded by an admin in **/admin-v4 → Record payment**. That creates a `paid` payment with id `manual-<method>-<timestamp>`, and the same trigger updates the booking.

If Razorpay keys are **not set**, the Pay button returns: *"Online payments are not switched on yet. Please WhatsApp us to pay."* Nothing breaks.

---

## 12. Customer account area (`/account`)

Requires sign-in + complete profile. Data comes from `GET /api/me`, `GET /api/bookings`, `GET /api/videos`.

| Section / tab | What it shows | Buttons and what they do |
|---|---|---|
| **Header / summary** | Total bookings, upcoming, completed, recordings available, highlights available, next match | — |
| **"Your game is now live!" banner** | Appears when an admin publishes a live stream linked to one of your bookings | Watch: opens the stream |
| **Bookings** (default tab) | Every booking with status, date, ground, total, paid, "To pay" | **View booking details** (`GET /api/bookings?ref=`: payments, videos, live stream). **Pay advance / Pay in full / Pay balance** run the Razorpay flow |
| **Videos** | Your match videos (grouped "Your match", by event, or "Shared with you"), each locked or unlocked | Opens `/watch?id=…` |
| **Access codes** | "Unlock videos from leagues and events" | Enter code: `POST /api/redeem` |
| **Payments / Receipts** | Paid payments with amount, purpose, date | — |
| **Profile** (Personal information) | Name, email, mobile, team, city, preferred sport, club/academy, customer type (Player, Tournament Organiser, …), WhatsApp opt-in | **Save profile**: `POST /api/me` |
| **Password** | New password + confirm | **Update password** (Supabase) |
| **Recent activity** | Last 25 events: booking submitted, approved & quoted, payments, videos delivered, live published | — |
| Other | **WhatsApp us**, **Log out** | — |

`internal_note` (admins' private notes) is **removed** from every booking the customer receives.

---

## 13. Video delivery and who can watch what

### 13.1 How videos get attached
| Way | Screen | What it does |
|---|---|---|
| **Admin PWA → Video Delivery** (main way) | `/admin/videos` | Search a booking, add one or many videos (YouTube URL or Bunny Stream ID), content type (full match, match/individual/team highlights, …), title, description, thumbnail, duration, **Save as draft** or **Publish immediately**. Creates `videos` rows + a `video_entitlements` row for the booking's customer + an audit log. **No email is sent from here.** |
| Admin PWA: edit / unpublish / delete | same | Edit fields. Unpublish or revoke sets `revoked_at` on entitlements. Delete removes the video |
| **/admin-v4 → Add video** | `/admin-v4` | Attach to a **booking** (emails "video ready" if completed, or "balance due" if awaiting balance) or to an **event** (emails all event members if the video is free). Can set a price for event videos |

### 13.2 Access rules (`videoAccess()` in `core.js`)

```mermaid
flowchart TD
    V[Customer opens a video] --> P{"Published and not draft/revoked?"}
    P -- no --> NONE[No access - 403]
    P -- yes --> BK{Video linked to a booking?}
    BK -- yes --> OWN{"Customer owns the booking, or has an entitlement?"}
    OWN -- no --> NONE
    OWN -- yes --> PAID{"Booking completed AND fully paid?"}
    PAID -- yes --> FULL[FULL video]
    PAID -- no --> LOCK1["LOCKED: balance due, shows 1-min teaser + Pay balance"]
    BK -- no --> ENT{Has a direct entitlement?}
    ENT -- yes --> FULL
    ENT -- no --> MEM{"Member of the video's event (redeemed a code)?"}
    MEM -- no --> NONE
    MEM -- yes --> PR{Video has a price?}
    PR -- no --> FULL
    PR -- yes --> BOUGHT{Already purchased?}
    BOUGHT -- yes --> FULL
    BOUGHT -- no --> LOCK2["LOCKED: purchase, teaser + Buy for price"]
```

### 13.3 The watch page (`/watch?id=…`)
- **Unlocked:** full embedded player. YouTube uses the privacy-enhanced `youtube-nocookie.com` embed. Bunny Stream uses a **signed link valid for 4 hours** (`BUNNY_LIBRARY_ID` + `BUNNY_TOKEN_KEY`).
- **Locked:** a teaser (first **60 seconds** of a separate teaser YouTube video, if one was set) and a **Pay balance** or **Buy** button (same Razorpay flow; video purchases use `POST /api/pay {videoId}`).
- The full video reference (`full_ref`) is **never sent to the browser** unless the video is unlocked.

> ⚠️ **Honest note:** for YouTube-hosted videos, once a customer has access, the page also gives them the YouTube **watch URL**. Anyone they share that link with can watch it (YouTube "unlisted" behaviour). Bunny Stream signed links expire after 4 hours and are the stronger option for paid content.

---

## 14. Events and access codes

Used for leagues, schools and tournaments, where **many players** should see the same videos.

```mermaid
sequenceDiagram
    actor A as Admin (/admin-v4)
    actor O as Organiser
    actor P as Player
    participant API
    participant DB

    A->>API: create_event (name, organiser, venue, date, optional booking ref)
    A->>API: create_code (auto e.g. DPS-26-K7M2Q9XW3H, or custom, max uses, expiry)
    A->>O: Shares the code
    O->>P: Distributes code to players
    P->>API: /account Access codes, POST /api/redeem {code}
    API->>DB: RPC redeem_code (locks the code row, checks active / expiry / max uses)
    DB-->>API: event id, player added to event_members
    API-->>P: "Joined <event>, N videos", plus email "codeRedeemed"
    A->>API: add_video to the event (free, or with a price)
    API-->>P: Email "video ready" (free videos only)
```

- Codes are uppercase letters, digits and dashes (4–40 chars). Auto codes avoid confusing characters (no 0/O/1/I).
- Redeeming the same code twice is harmless: you're already a member and it isn't counted again.
- Errors shown: *invalid*, *expired*, *used up*.
- Admin can **toggle** a code active or inactive.

---

## 15. Live streaming

### 15.1 Admin side (Admin PWA → Live Streaming)
- **Create stream:** title, home/away team, sport, competition, venue, provider (**XbotGo**, **YouTube Live**, **Pixellot**, **Other**), playback URL (must be a valid public `https://` URL; private/local addresses are refused), thumbnail, start time + duration (15–720 min), visibility, and linked booking or event.
- **Visibility:**
  - *All authenticated customers*: any signed-in user can watch.
  - *Restricted to associated booking*: only the booking's owner, members of the linked event, and admins.
- **Save as draft / Schedule publication / Publish immediately.**
- **Actions on an existing stream:** publish, end, cancel, archive, edit. Every change is written to `admin_audit_logs`.
- **Publishing a stream linked to a booking** creates an in-app **live notification** for that customer ("Your game is now live!" banner on `/account`). Ending or cancelling switches it off.

### 15.2 Public side (`/live`)
`GET /api/live` returns `active` (live right now, judged by the **server clock**: status `live` and inside the start–end window) and `scheduled` (upcoming).

| Visitor state | What they get |
|---|---|
| Not signed in | Cards for live and scheduled matches with **Log in to watch** / **Sign up** |
| Signed in, not allowed (restricted stream) | Card marked restricted, no playback link |
| Signed in and allowed / admin | Playback: embedded player if the provider allows embedding, otherwise an "open stream" link |

Streams past their end time automatically stop showing as live. No admin action is needed for that.

---

## 16. Contact form and enquiries

```mermaid
flowchart LR
    V[Visitor on /contact] -->|POST /api/contact| S{"Honeypot filled?"}
    S -- yes --> FAKE["Pretend success (bot), nothing saved"]
    S -- no --> VAL["Validate name, message, email or phone"]
    VAL --> DB[(messages table)]
    DB --> EM[Email adminNewMessage to ADMIN_EMAILS]
    DB --> PWA[Admin PWA Enquiries list]
    PWA --> FU["Admin sets New / Contacted / Completed / Cancelled + internal notes, Reply by WhatsApp / call / email"]
```

---

## 17. Every email the system sends

All emails go through **Resend** (`sendEmail` in `core.js`) from `EMAIL_FROM` (e.g. `SportsAlgo Bookings <bookings@sportsalgo.in>`), with replies going to `EMAIL_REPLY_TO`. Admin copies go to `ADMIN_EMAILS` (comma-separated). Designs are in `server/v4/_lib/emails.js`. Subject, title, intro and button text can be overridden from Admin PWA → Email Templates.

| # | Template key | Sent to | When |
|---|---|---|---|
| 1 | `bookingReceived` | Customer | Booking submitted |
| 2 | `adminNewBooking` | Admin inbox | Booking submitted |
| 3 | `bookingConfirmed` | Customer | Admin quotes the booking (PWA or /admin-v4) |
| 4 | `paymentReminder` | Customer | /admin-v4 → Remind |
| 5 | `paymentReceipt` | Customer | Any payment marked paid (online or recorded) |
| 6 | `adminPaymentReceived` | Admin inbox | Any payment marked paid |
| 7 | `balanceDue` | Customer | /admin-v4 Mark played with balance due; /admin-v4 Add video while awaiting balance |
| 8 | `videoReady` | Customer / event members | Booking completed with published videos; /admin-v4 Add video on a completed booking or free event video |
| 9 | `codeRedeemed` | Customer | Access code redeemed |
| 10 | `bookingCancelled` | Customer | /admin-v4 Cancel (unless "notify" is off) |
| 11 | `adminNewMessage` | Admin inbox | Contact form sent |

**Login emails** (confirm sign-up, 6-digit code, reset password) are sent by **Supabase Auth** through Resend SMTP. They are configured in the Supabase dashboard, not in this code.

**Behaviour if email fails:** the action still succeeds (the booking is saved, the payment is recorded). The failure is logged, and **there is no retry**. Exception: Admin PWA quote shows "Quote saved, but email failed" so the admin knows. If `RESEND_API_KEY` is missing, emails are silently skipped.

> Cancelling a still-`requested` booking from the **Admin PWA** does **not** email the customer. Use /admin-v4 Cancel if they should be told.

---

## 18. Admin PWA (`/admin/`): page-by-page

**Install:** open `https://sportsalgo.in/admin/` on a phone → "Add to Home Screen" (the app shows its own install prompt). It opens full-screen like a native app.
**Sign in:** Google only (the "Supabase Configuration Required" screen appears if site config is missing). The server must confirm admin status (`GET /api/admin/auth/verify`). Non-admins see **Unauthorized**.
**Data refresh:** most screens use one **snapshot** (`GET /api/admin/snapshot`: all team bookings, event requests and enquiries). It's cached for 30 seconds and **refreshed in the background every 90 seconds**. A **sync status bar** shows the last update time and whether you're offline. Changes are refused while offline.
**Service worker** (`admin-public/sw.js`): caches only the app shell under `/admin/`. It **never** caches API data, tokens or customer data, and never touches the public website.

| Menu item | Route | What you see | What you can do |
|---|---|---|---|
| **Dashboard** | `/` | Counts by status (New, Contacted, Confirmed, Advance paid, Completed, Cancelled), pending follow-ups, upcoming matches (next 8), recent bookings, events and enquiries | Tap any record to open it |
| **Bookings** | `/bookings` | Team bookings table: ref, customer, date, kick-off, ground, estimate, status | Open the **Booking detail** panel (below). Call / WhatsApp buttons |
| **Video Delivery** | `/videos` | Bookings with their videos + recent video audit log | Add videos (draft/publish), edit, unpublish, delete ([§13](#13-video-delivery-and-who-can-watch-what)) |
| **Live Streaming** | `/live` | All streams, bookings and events to link, audit log | Create, schedule, publish, end, cancel, archive ([§15](#15-live-streaming)) |
| **Calendar** | `/calendar` | Bookings on a calendar by match date | Open a booking |
| **School & Venue** | `/events` | Event (multi-day) requests: organisation, contact, dates, days, total hours | Set New / Contacted / Cancelled, internal notes, call or WhatsApp, link to /admin-v4 to quote |
| **Enquiries** | `/enquiries` | Contact-form messages | Set New / Contacted / Completed / Cancelled, notes, reply by WhatsApp, phone or email |
| **Payments** | `/payments` | **Summary only**: confirmed awaiting advance, advances paid, estimated outstanding, completed totals | Link to /admin-v4 for receipts and recording payments |
| **Pricing** | `/pricing` | Current package rates and partner discount, last updated by whom | Change prices ([§21](#21-pricing-control)) |
| **Email Templates** | `/email-templates` | All 11 templates, with overrides marked | Edit subject/title/intro/button, preview, **send test to yourself**, reset to default ([§22](#22-email-template-control)) |
| **Settings** | `/settings` | Backend health (Supabase connected, write mode), **Push notifications card**, install prompt | Enable/disable push on this device, send a test push |

### Booking detail panel (inside Bookings / Dashboard / Calendar)
- Customer name, team, email, phone (tap to call or WhatsApp), WhatsApp opt-in, ground (**Open Maps**), date, kick-off, hours, service, sport, rate, estimate, notes.
- **Final quote & customer confirmation email:** enter total (pre-filled from the estimate) and advance (default 50%) plus an optional note to the customer, then **Confirm**. The status becomes `awaiting_advance` and the customer gets the `bookingConfirmed` email. If the email fails, the panel says so.
- **Follow-up status:** New ↔ Contacted, or **Cancelled** (asks "Yes, mark cancelled?").
- **Internal notes:** private, never shown to the customer.
- Link: **"Manage quote, payments and match status"**, which opens `/admin-v4#booking=<ref>`.

---

## 19. Full admin portal (`/admin-v4`)

Same login, same admin check. Calls `GET/POST /api/admin`.

| View / action | What it does |
|---|---|
| **Overview** | Counts per status, money **paid** and **outstanding**, latest 8 bookings |
| **Bookings list** (filter by status/kind, search) | Up to 200 latest; search by ref, ground, sport, name, phone, organisation |
| **Booking detail** | Booking + customer + payments + videos + linked events + what's payable |
| **Confirm** (quote) | Same rules as the PWA quote; emails `bookingConfirmed` |
| **Remind** | Emails `paymentReminder` if something is payable |
| **Mark played** | Only from `booked`. If fully paid it becomes `completed` and sends "video ready" emails; otherwise `awaiting_balance` and a "balance due" email |
| **Cancel** | Any status. Reason saved in internal notes; emails the customer unless notify is off |
| **Record payment** | Cash, UPI or bank amount. Creates a paid payment (`manual-…`), the trigger updates the booking, and receipts are emailed. Purpose is chosen automatically (advance/full/balance) |
| **Note** | Save internal note |
| **Add video / Update video** | Attach to a booking or event, set price (event videos), publish/unpublish |
| **Events** | List events with their codes, videos and member counts |
| **Create event / Create code / Toggle code** | See [§14](#14-events-and-access-codes) |
| **Payments** | Last 200 paid payments with customer, booking ref and video |
| **Messages** | Last 200 contact messages |

---

## 20. Admin push notifications

Goal: every admin's phone buzzes the moment a booking comes in.

```mermaid
sequenceDiagram
    participant A as Admin phone (PWA)
    participant API as /api/admin/push/*
    participant DB as Supabase
    participant WP as Browser push service (Google/Apple/Mozilla)

    A->>API: Settings, Enable notifications (GET public-key, then POST subscribe)
    API->>DB: save admin_push_subscriptions (endpoint + keys)
    Note over DB: Later, a customer books...
    DB->>DB: Trigger inserts notification_events BOOKING_CREATED
    API->>DB: dispatchDueEvents: claim events (SKIP LOCKED + lease)
    API->>WP: Send encrypted web push (VAPID) to each active admin device
    WP->>A: "New booking SA-..." notification, tap opens /admin/bookings?ref=...
    API->>DB: Record delivery: sent / retry / expired (410, so device deactivated)
```

- Needs `PUSH_NOTIFICATIONS_ENABLED=true` plus `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`.
- Dispatch runs **inline when a booking is created** (the booking waits at most 1.5 s for it). Failed deliveries are retried up to 5 times with back-off, but **only when the dispatcher runs again**: on the next booking, or when something calls `POST /api/admin/push/dispatch` with `PUSH_DISPATCH_SECRET`. **No cron job is configured in `vercel.json`**, so there is no timed retry.
- Revoked admins' devices are excluded. Devices the push service reports as gone (HTTP 410) are deactivated.
- **Test push** button in Settings (15-second cooldown).
- Logging out unsubscribes the device.

---

## 21. Pricing control

```mermaid
flowchart LR
    A["Admin PWA Pricing: edit 6 rates + partner %"] -->|PATCH /api/admin/pricing| DB[(pricing_settings row 'default')]
    DB --> AUD[admin_audit_logs]
    DB -->|"cache cleared, others refresh within 30s"| PUB["GET /api/pricing"]
    PUB --> PAGES["Home / Services / Process / Book: every data-sa-price element"]
    DB --> EST[Server-side estimate on new bookings]
```

- Each rate must be between **₹100 and ₹5,00,000**. Partner discount is **0–90%**.
- Existing bookings and quotes are **not** changed when prices change. Only new estimates use the new rates.

---

## 22. Email template control

- Admin PWA → **Email Templates** lists all 11 templates ([§17](#17-every-email-the-system-sends)).
- Editable parts: **subject**, **eyebrow** (small label), **title**, **lead** (intro paragraph), **button label**. Placeholders like `{{ref}}` are filled in automatically. Values are HTML-escaped.
- **Preview** renders the real design with sample data. **Send test** emails it to the signed-in admin.
- **Reset** deletes the override and goes back to the default. Every change is audit-logged.
- Overrides are cached on the server for **60 seconds**.
- Booking tables, amounts and layout are fixed in code. Only the wording above is editable.

---

## 23. API endpoint reference (every endpoint)

All endpoints live under `/api/`. Vercel runs **6 functions** (`api/*.js|ts`). Pretty paths are rewritten to them. Responses are JSON with `Cache-Control: no-store`.

### Public (no login)
| Method + path | Real function | What it does |
|---|---|---|
| `GET /api/pricing` | `api/public.js?route=pricing` | Active prices + services map |
| `GET /api/live` | `api/public.js?route=live` | Live and scheduled streams (playback only if signed in and allowed) |
| `GET /api/live?id=` | same | One stream |
| `POST /api/contact` | `api/public.js?route=contact` | Save a contact message + email the admin |

### Customer (signed in)
| Method + path | Function | What it does |
|---|---|---|
| `GET /api/me` | `api/customer.js?route=me` | Profile, summary counts, recent activity, live notifications (creates the profile on first call) |
| `POST /api/me` | same | Update allowed profile fields |
| `GET /api/bookings` | `api/customer.js?route=bookings` | My bookings (max 100) + what's payable + live flag |
| `GET /api/bookings?ref=` | same | One booking + paid payments + videos + active live stream |
| `POST /api/bookings` | same | Create a booking ([§8](#8-booking-flow-team-match-and-event)) |
| `GET /api/videos` | `api/customer.js?route=videos` | All my videos with locked/unlocked state |
| `GET /api/videos?id=` | same | One video + embed link (if unlocked) or teaser |
| `POST /api/redeem` | `api/customer.js?route=redeem` | Redeem an access code |
| `POST /api/pay` | `api/payments.js?route=pay` | Start a Razorpay payment (booking or video) |
| `POST /api/pay-verify` | `api/payments.js?route=pay-verify` | Confirm a payment after checkout |

### Razorpay (server to server)
| `POST /api/razorpay-webhook` | `api/razorpay-webhook.js` | Signed webhook: `order.paid`, `payment.captured`, `payment.failed` |
|---|---|---|

### Admin PWA (admin only), all through `api/admin-console.ts`
| Method + path | What it does |
|---|---|
| `GET /api/admin/auth/verify` | Confirms you're an admin; returns your name and email |
| `GET /api/admin/health` | Backend status |
| `GET /api/admin/snapshot` | Bookings + events + enquiries + dashboard metrics |
| `GET /api/admin/dashboard` | Metrics only |
| `GET / PATCH /api/admin/bookings` | List team bookings / quote, follow-up, cancel requested, notes |
| `GET / PATCH /api/admin/events` | List event requests / follow-up, notes |
| `GET / PATCH /api/admin/enquiries` | List messages / follow-up, notes |
| `GET / POST / PATCH / DELETE /api/admin/videos` | Video delivery |
| `GET / POST / PATCH /api/admin/live` | Live streams |
| `GET / PATCH /api/admin/pricing` | Pricing |
| `GET / PATCH / POST /api/admin/email-templates` | List and edit / preview and test-send |
| `GET /api/admin/push/public-key` | VAPID public key + enabled flag |
| `GET /api/admin/push/status` | Is this device subscribed? |
| `POST / DELETE /api/admin/push/subscribe` | Subscribe / unsubscribe this device |
| `POST /api/admin/push/test` | Send a test push to this device |
| `POST /api/admin/push/dispatch` | Run the dispatcher (admin token **or** `PUSH_DISPATCH_SECRET`) |

### Full admin portal (admin only), `api/admin.js` = `/api/admin`
`GET ?view=overview | bookings | booking | events | payments | messages` and `POST {action: confirm | remind | mark_played | cancel | record_payment | note | add_video | update_video | create_event | create_code | toggle_code}`.

**Standard error codes:** 400 bad input · 401 sign in again · 403 not allowed / profile incomplete · 404 not found · 405 wrong method · 409 conflict (wrong status, already paid, changed by someone else) · 429 too many bookings · 502 payment provider error · 503 a service isn't configured (Supabase, Razorpay, Bunny).

---

## 24. Database reference (every table)

Supabase Postgres. **Row-Level Security is ON for every table.** Browsers cannot read or write tables directly (all grants are revoked from `anon` and `authenticated`). Only the server, with the secret key, can.

| Table | Holds | Written by |
|---|---|---|
| `profiles` | One row per signed-in person: name, email, phone, team, city, sport, club, type, avatar, WhatsApp opt-in, **is_admin** | Trigger on sign-up, `/api/me`, admin promotion |
| `bookings` | Every team/event request: ref, status, service, sport, date, kick-off, hours, ground, map pin, `details` (JSON), estimate, total, advance, amount paid, admin note (customer-visible), internal note (private), follow-up, timestamps | `/api/bookings`, admin actions, payment trigger |
| `payments` | Every payment attempt: purpose (advance/full/balance/video), amount (₹), status (created/paid/failed), Razorpay order and payment IDs | `/api/pay`, `markPaid`, webhook, Record payment |
| `events` | Leagues, schools, tournaments | /admin-v4 |
| `access_codes` | Codes, max uses, uses, expiry, active | /admin-v4, `redeem_code` |
| `event_members` | Who joined which event, and via which code | `redeem_code` |
| `videos` | Title, provider (youtube/bunny), `full_ref`, teaser, price, content type, delivery status, published, thumbnail | Admin PWA / /admin-v4 |
| `video_entitlements` | Direct grants of a video to a user (revocable) | Admin PWA Video Delivery |
| `video_purchases` | Paid event-video unlocks | Payment trigger |
| `messages` | Contact-form messages + follow-up + notes | `/api/contact`, Admin PWA |
| `live_streams` | Streams: provider, URL, visibility, status, start/end | Admin PWA |
| `live_notifications` | "Your game is now live" banners per customer | Admin PWA (publish) |
| `admin_push_subscriptions` | Admin devices for push | Admin PWA Settings |
| `notification_events` | Outbox: one row per new booking | Trigger |
| `notification_deliveries` | One row per event × device, with retry state | Push dispatcher |
| `admin_audit_logs` | Who did what (videos, live, pricing, templates) | Admin PWA |
| `email_templates` | Email wording overrides | Admin PWA |
| `pricing_settings` | Single row `default` with 6 rates + partner % | Admin PWA |

**Database functions and triggers**
| Name | Fires on | Does |
|---|---|---|
| `handle_new_user` | New row in `auth.users` / email or phone change | Creates or updates the profile; marks allowlisted emails as admin |
| `apply_receipt` | Payment inserted as paid / changes to paid | Adds the amount to the booking, moves status, blocks overpayment; records video purchases |
| `enqueue_booking_created_notification` | New booking | Adds a `BOOKING_CREATED` outbox event |
| `redeem_code(code, user)` | Called by `/api/redeem` | Atomic, locked code redemption |
| `claim_due_notification_events` | Called by the push dispatcher | Safely claims events so two servers never send twice |
| `touch_updated_at` | Updates | Keeps `updated_at` current |

---

## 25. Things that happen automatically

| Trigger | Automatic result |
|---|---|
| Someone signs in for the first time | Profile row created (database trigger **and** server fallback) |
| Allowlisted Gmail signs in with Google | Becomes admin |
| Booking submitted | Outbox event, push to admins, 2 emails |
| Payment confirmed | Booking amount and status updated, receipts emailed, video-ready emails if now completed |
| Balance paid while `awaiting_balance` | Booking → `completed`, videos unlock, "video ready" email |
| Live stream end time passes | Stops showing as live (server clock check) |
| Admin publishes a booking-linked stream | Customer sees the "live" banner |
| Push device returns 410 Gone | Device deactivated |
| Price changed | Website prices update within ~30 s |

---

## 26. What the system does NOT do

Knowing these avoids surprises:

1. **No automatic availability/clash check.** Two bookings can request the same ground and time. The coordinator decides.
2. **No automatic refunds.** Refunds are done in the Razorpay dashboard, and **the website is not told**: the booking stays marked paid. Adjust or cancel it in /admin-v4 by hand.
3. **No email retry.** A failed email is logged, not re-sent.
4. **No timed push retry.** There is no cron ([§20](#20-admin-push-notifications)).
5. **No SMS / WhatsApp automation.** WhatsApp is only click-to-chat links.
6. **No automatic quote.** Event bookings get no estimate. Team estimates are guidance only, and the admin always sets the final price.
7. **No customer-side cancellation or rescheduling.** The customer must contact SportsAlgo.
8. **Public website is not an installable app.** Only `/admin/` is a PWA.
9. **No invoices/GST documents generated.** Emails act as receipts. Razorpay can issue invoices separately.
10. **The admin allowlist isn't managed from a screen.** It's set in env/code, and removing an admin needs a database edit.
11. **Recording a payment, marking played and access codes are not in the Admin PWA.** Use /admin-v4.

---

## 27. How the site is built and deployed

```mermaid
flowchart LR
    G[git push to GitHub main] --> V[Vercel build: npm run build]
    V --> S1["Step 1: python tools/build.py: source/*.dc.html into site/*.dc.html, index.html, site-config.js (public keys baked in)"]
    V --> S2["Step 2: tsc + vite build: src/ React app into site/admin/"]
    V --> S3["Step 3: verify outputs + check no secrets leaked into site/"]
    S1 --> OUT[site/ = static output]
    S2 --> OUT
    OUT --> CDN[Vercel CDN serves pages]
    API[api/*.js, api/*.ts] --> FN["6 Vercel serverless functions (Node)"]
```

- **Build-time settings:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `WHATSAPP_NUMBER`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID` are written into `site/site-config.js` **when the site is built**. Changing them in Vercel needs a **redeploy**.
- **Runtime settings:** everything else (secret keys, Razorpay, Resend, Bunny, VAPID) is read by the functions on each request.
- **Local development:** `npm run dev` rebuilds the public pages, then starts Vite on port 3000. API routes are served by a dev middleware that loads `.env` / `.env.local`.
- **Tests:** `npm test` (38 unit tests), `npm run test:db` (45 database lifecycle checks on an in-memory Postgres), `tests/db/v4_portal_live.test.js`, `tests/db/admin_push.test.js`, `npm run lint`, `npx tsc --noEmit`.

---

## 28. Environment variables (every setting)

| Variable | Used by | Required? | What happens if missing |
|---|---|---|---|
| `SUPABASE_URL` | build + server | **Yes** | Accounts and everything dynamic is off |
| `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | build + server | **Yes** | Sign-in is off; server can't verify users (503) |
| `SUPABASE_SECRET_KEY` (`sb_secret_…`) | server | **Yes** | All data APIs return 503 |
| `SITE_URL` | server | Recommended | Defaults to `https://sportsalgo.in`; used for links in emails |
| `WHATSAPP_NUMBER` | build | Recommended | Defaults to `919205898007` |
| `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID` | build | Optional | "Another ground" map picker unavailable (typing the ground still works) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | server | For online payments | "Online payments are not switched on yet. Please WhatsApp us" |
| `RAZORPAY_WEBHOOK_SECRET` | server | For webhook | Webhook rejects everything (browser confirmation still works) |
| `RESEND_API_KEY` | server | For emails | Emails silently skipped |
| `EMAIL_FROM` | server | Recommended | Defaults to `SportsAlgo Bookings <booking@sportsalgo.in>` (**singular "booking"**). Set it to your verified sender |
| `EMAIL_REPLY_TO` | server | Optional | Defaults to `sportsalgo.in@gmail.com` |
| `ADMIN_EMAILS` | server | Recommended | Admin notifications go to `sportsalgo.in@gmail.com` |
| `ADMIN_ALLOWED_EMAILS` | server | Optional | Built-in list of 3 admin Gmails is used |
| `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY` | server | Only for Bunny videos | Bunny videos return "Video hosting is not switched on yet" |
| `PUSH_NOTIFICATIONS_ENABLED`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | server | For admin push | Push card shows not configured |
| `PUSH_DISPATCH_SECRET` | server | Optional | Only admins can trigger the dispatcher |
| `SUPABASE_JWKS_URL` | — | Listed in `.env.example` but **not used** by current code | — |

---

## 29. Repository map (where everything lives)

```
api/                     6 Vercel function entry points (thin routers)
  public.js              /api/pricing, /api/live, /api/contact
  customer.js            /api/me, /api/bookings, /api/videos, /api/redeem
  payments.js            /api/pay, /api/pay-verify
  razorpay-webhook.js    /api/razorpay-webhook
  admin.js               /api/admin (full portal)
  admin-console.ts       /api/admin/* (Admin PWA)
server/
  v4/                    Customer + payment + legacy-admin logic (CommonJS)
    _lib/core.js         Supabase client, auth, Razorpay, emails, payment settlement, video access
    _lib/emails.js       All 11 email designs
    _lib/emailTemplates.js  Template catalogue + override cache
    _lib/pricing.js      Prices, partner grounds, estimate calculator
    _lib/media.js        URL validation, live-window logic, audit log helper
    _lib/push.js         Web push + outbox dispatcher
  admin/*.ts             Admin PWA endpoints
  auth/admin.ts          Admin check for TS endpoints
  integrations/operations.ts  Maps DB rows to Admin PWA records; quote/follow-up rules
  services/operationsService.ts  Dashboard metrics
  validation/schemas.ts  Zod input validation
src/                     Admin PWA (React) source
admin-public/            PWA manifest, service worker, icons
source/                  Public page sources (*.dc.html)
site/                    Built output served by Vercel (+ account.js, maps.js, reel.js, support.js…)
supabase/                schema.sql, updated_schema.sql, migrations/, sync_hosted.sql (one-off, already applied)
tests/                   Unit, DB and browser tests
tools/                   build.py, build-all.mjs, make-reel-clip.sh
vercel.json              Build, rewrites, security headers, function bundling
```

**Not used by the live site** (kept for history/reference): `admin/Code.gs`, `admin/Code.v1.backup.gs` (old Google Apps Script backend), `SportsAlgo_Pages_Live_and_About/` (design drafts), `site/vercel.json` (ignored; only the root `vercel.json` counts), `supabase/schema.sql` (older base schema).

---

## 30. Glossary

| Term | Meaning |
|---|---|
| **Ref** | Booking reference like `SA-3112-4821` (day, month, random) |
| **Estimate** | Automatic price guide at booking time |
| **Quote** | The admin's final total + advance |
| **Advance** | First payment that locks the booking (default 50%) |
| **Balance** | Remaining amount after the match |
| **Entitlement** | A direct grant of one video to one customer |
| **Event member** | A customer who redeemed an event's access code |
| **Teaser** | A short (≤ 60 s) public preview of a locked video |
| **Outbox** | Database table of things to notify, processed reliably |
| **RLS** | Row-Level Security: database rules that block direct browser access |
| **PWA** | Progressive Web App: a website you can install like an app |
| **Webhook** | Razorpay calling our server directly to report a payment |
| **Service role / secret key** | The server-only key that can read and write the database |

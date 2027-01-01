# Razorpay: Complete Integration Analysis and Setup Guide

> **Status (31 Dec 2026):** the Razorpay integration is **fully written and tested in code**. Nothing in the code needs to change to turn it on. What's left is **account setup (KYC), keys, a webhook and testing**. Once these are done, customers can pay advances, balances and video purchases online on sportsalgo.in.
>
> Related: [workflow.md §11](workflow.md#11-payment-flow) · [DEPLOYMENT_READINESS.md](DEPLOYMENT_READINESS.md) · [system architecture image](docs/diagrams/system-architecture.svg) (band 4 is the Razorpay flow) · [database image](docs/diagrams/supabase-database.svg)

---

## 1. What Razorpay is used for

| Payment | Who pays | When | Amount decided by |
|---|---|---|---|
| **Advance** | Customer | After the admin quotes a booking (`awaiting_advance`) | Admin's quoted advance (default 50% of total) |
| **Full payment** | Customer | Same time, instead of the advance | Total minus anything already paid |
| **Balance** | Customer | After advance (`booked`) or after the match (`awaiting_balance`) | Total minus paid |
| **Video purchase** | Event member | A paid video in an event they joined with a code | Video's price set by admin |

Cash, direct UPI or bank transfers **don't** go through Razorpay. Admins record them in `/admin-v4 → Record payment`, and the database applies them the same way.

---

## 2. Every file involved

| File | Role |
|---|---|
| `site/account.js` → `pay()` | Calls `/api/pay`, loads `https://checkout.razorpay.com/v1/checkout.js`, opens the popup (theme `#C41E1E`, prefilled name/email/phone), sends the result to `/api/pay-verify`, handles dismiss and failure messages |
| `source/Account.dc.html` | **Pay advance / Pay in full / Pay balance** buttons on bookings |
| `source/Watch.dc.html` | **Pay balance** (locked booking video) and **Buy** (paid event video) buttons |
| `server/v4/pay.js` (`POST /api/pay`) | Works out the amount on the server, creates a `payments` row, creates the Razorpay **order**, returns checkout options |
| `server/v4/pay-verify.js` (`POST /api/pay-verify`) | Verifies the **checkout signature**, checks the payment belongs to the caller, calls `markPaid` |
| `server/v4/razorpay-webhook.js` (`POST /api/razorpay-webhook`) | Verifies the **webhook signature**; `order.paid` / `payment.captured` call `markPaid`; `payment.failed` marks the row failed |
| `server/v4/_lib/core.js` | `razorpayKeys()`, `razorpayCreateOrder()`, `verifyCheckoutSignature()`, `verifyWebhookSignature()`, `payable()`, `markPaid()`, `afterPaid()` |
| `supabase/updated_schema.sql` → trigger `apply_receipt` | Applies a paid payment to the booking or video purchase **atomically**; blocks overpayment |
| `api/payments.js`, `api/razorpay-webhook.js` | Vercel function entry points |
| `vercel.json` | Rewrites `/api/pay` and `/api/pay-verify` to `api/payments.js` |
| `server/v4/_lib/emails.js` | `paymentReceipt` (customer) and `adminPaymentReceived` (admin) emails |

---

## 3. End-to-end flow

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant B as Browser
    participant PAY as /api/pay
    participant VER as /api/pay-verify
    participant WH as /api/razorpay-webhook
    participant DB as Supabase
    participant RZ as Razorpay

    C->>B: Click "Pay advance"
    B->>PAY: {ref, purpose:"advance"} + Bearer token
    PAY->>DB: booking WHERE ref AND user_id = caller
    PAY->>PAY: payable(booking) gives the amount (server-side only)
    PAY->>DB: INSERT payments (status created, amount)
    PAY->>RZ: POST /v1/orders {amount x 100 paise, INR, receipt = payment id, notes}
    RZ-->>PAY: order {id, amount, currency}
    PAY->>PAY: check order.amount == amount x 100 and currency INR
    PAY->>DB: UPDATE payments SET razorpay_order_id
    PAY-->>B: {key, order_id, amount, currency, name, description, prefill}
    B->>RZ: Checkout popup opens
    C->>RZ: Pays (UPI / card / netbanking / wallet)
    RZ-->>B: {razorpay_order_id, razorpay_payment_id, razorpay_signature}
    par Browser path
        B->>VER: signature payload
        VER->>VER: HMAC_SHA256(order_id|payment_id, KEY_SECRET) == signature?
        VER->>DB: payment belongs to caller?
        VER->>RZ: GET /v1/payments/{id}
        VER->>DB: markPaid then UPDATE status=paid WHERE status != paid
    and Webhook path
        RZ->>WH: order.paid (X-Razorpay-Signature)
        WH->>WH: HMAC_SHA256(raw body, WEBHOOK_SECRET) == header?
        WH->>RZ: GET /v1/payments/{id}
        WH->>DB: markPaid (no-op if already paid)
    end
    DB-->>DB: TRIGGER apply_receipt: amount_paid += amount, status moves, no overpay
    VER->>C: (emails) receipt to customer + "payment received" to admin
    B-->>C: Page refreshes and shows paid
```

### 3.1 `markPaid(orderId, paymentId)`: the heart of it
1. Payment ID must look like `pay_XXXX`.
2. Load our `payments` row by `razorpay_order_id`.
3. If it's **already paid** with the same payment ID, return "already done" (idempotent). With a different payment ID it's a conflict (409).
4. **Re-fetch the payment from Razorpay** using the key ID and secret, and require all of:
   - `id` matches,
   - `order_id` matches,
   - `status === 'captured'` ⚠️ (see auto-capture below),
   - `currency === 'INR'`,
   - `amount === our amount × 100`.
5. `UPDATE payments SET status='paid', razorpay_payment_id, paid_at WHERE order_id = … AND status <> 'paid'`. Only one caller can win.
6. The database trigger updates the booking. Then `afterPaid()` sends emails (and "video ready" emails if the booking just became `completed`).

### 3.2 What the database trigger does on a paid payment
| Booking status before | Paid so far after this payment | New status |
|---|---|---|
| `awaiting_advance` | ≥ advance | `booked` |
| `awaiting_advance` | < advance | stays `awaiting_advance` |
| `booked` | any (≤ total) | stays `booked` |
| `awaiting_balance` | = total | `completed` (+ `completed_at`) and videos unlock |
| any other status, or paid > total | — | **refused**: "Receipt requires reconciliation" |

For **video purchases**: the buyer must be an event member, the video must be published, and its price must equal the amount paid. Then a `video_purchases` row is created.

---

## 4. Security checklist (already implemented)

| Threat | Protection |
|---|---|
| Customer edits the amount in the browser | Amount is never taken from the browser; computed by `payable()` / video price |
| Fake "payment success" sent to our server | Checkout signature HMAC with **key secret**; plus a server-side re-fetch from Razorpay |
| Fake webhook | Webhook signature HMAC with **webhook secret** (timing-safe compare); missing secret = reject |
| Paying someone else's booking | Booking looked up with `user_id = caller`; `pay-verify` checks the payment's owner |
| Same payment counted twice | `WHERE status <> 'paid'`; unique `razorpay_payment_id` and `razorpay_order_id` |
| Two different payments overpaying | Trigger locks the booking row and refuses paid > total (tested: "competing receipts cannot overpay") |
| Secret exposure | Key secret and webhook secret only in Vercel env; the browser only gets the **key ID** |

---

## 5. Setup: step by step

### Phase 0: Razorpay account and KYC (do first; approval takes ~2–5 working days)
1. Sign up at **dashboard.razorpay.com** with the business email.
2. Complete **Account Activation**: business type, PAN, GST (if any), bank account for settlements, address, authorised signatory details.
3. **Website details:** `https://sportsalgo.in`. Razorpay's team checks that the site has:
   - ✅ Terms & Conditions: `/terms`
   - ✅ Privacy Policy: `/privacy`
   - ✅ Refund & Cancellation Policy: `/refund`
   - ✅ Service / Shipping-equivalent policy: `/service-policy`
   - ✅ Contact page with email/phone: `/contact`
   - ✅ Visible pricing: `/services`
   All of these already exist. Make sure the domain is live before submitting.
4. Business category: services (photography / videography / sports services).

### Phase 1: Test mode (works before KYC approval)
Toggle **Test Mode** at the top of the dashboard.

**Step 1: Turn on automatic capture (critical).**
Account & Settings → **Payment Capture** → **Automatic**, with a short window such as 5–10 minutes.
*Why:* `markPaid` accepts only `captured` payments. With manual capture, payments stay `authorized`: the customer sees money leave, the booking never confirms, and Razorpay auto-refunds days later.

**Step 2: Generate test API keys.**
Account & Settings → **API Keys** → Generate Test Key. Copy the **Key ID** (`rzp_test_…`) and the **Key Secret**. The secret is shown only once.

**Step 3: Create a webhook secret** (you choose it). In PowerShell:
```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})
```

**Step 4: Add env vars in Vercel** (Project → Settings → Environment Variables):

| Name | Preview | Production (during testing) |
|---|---|---|
| `RAZORPAY_KEY_ID` | `rzp_test_…` | `rzp_test_…` |
| `RAZORPAY_KEY_SECRET` | test secret | test secret |
| `RAZORPAY_WEBHOOK_SECRET` | your string | your string |

Then **Redeploy** (env changes apply only to new deployments).

**Step 5: Create the webhook.** Account & Settings → **Webhooks** → Add New Webhook:
- **URL:** `https://sportsalgo.in/api/razorpay-webhook`. Use the **exact primary domain**. If `sportsalgo.in` redirects to `www.sportsalgo.in`, use the `www` version, because Razorpay does **not** follow redirects.
- **Secret:** the same string as `RAZORPAY_WEBHOOK_SECRET`.
- **Alert email:** your business inbox.
- **Active events:** ✅ `order.paid`, ✅ `payment.failed`. (`payment.captured` is also handled but not needed; ticking it just causes harmless duplicate calls.)

**Step 6: Test everything** (see §6).

### Phase 2: Go live (after KYC approval)
1. Switch to **Live Mode**. Set **Payment Capture → Automatic** again (Test and Live settings are separate).
2. **Generate Live Key** (`rzp_live_…`).
3. **Create the webhook again in Live mode** (test webhooks don't carry over): same URL, same events, a secret (new or same).
4. Vercel: set **Production** to the live key ID, live key secret and live webhook secret. Keep **Preview** on test keys, so preview deploys can never take real money.
5. **Redeploy Production.**
6. Do one **real ₹ payment** on a real booking you create for yourself, check everything (§6), then **refund** it from Razorpay → Payments and cancel the test booking in `/admin-v4`.

---

## 6. Test plan (do all of it in Test mode, then the key parts again in Live)

**Test payment methods (Test mode):**
- UPI: `success@razorpay` (succeeds), `failure@razorpay` (fails)
- Card: `4111 1111 1111 1111`, any future expiry, any CVV, OTP if asked (if Razorpay rejects a card, use one from the test-card list in Razorpay's docs)
- Netbanking: pick any bank and choose Success or Failure on the mock page

| # | Scenario | How | Expected result |
|---|---|---|---|
| 1 | Advance payment | Book → admin quotes (e.g. total ₹1,000, advance ₹500) → /account **Pay advance** → `success@razorpay` | Popup closes; booking shows **Advance paid / booked**; `payments` row `paid`; receipt + admin emails; Razorpay → Webhooks shows **200** |
| 2 | Balance after match | `/admin-v4` → Mark played → /account **Pay balance** | Booking **completed**; videos unlock; "video ready" email if videos are attached |
| 3 | Pay in full | New quote → **Pay in full** | Goes straight to `booked` with amount_paid = total |
| 4 | Failed payment | `failure@razorpay` | Toast "Payment failed…"; nothing marked paid; webhook `payment.failed` marks row `failed`; customer can try again |
| 5 | Closed tab after paying | Pay, then close the tab right as the popup succeeds | Booking still becomes paid **via the webhook** within seconds |
| 6 | Dismissed popup | Open the popup and close it | Nothing happens; row stays `created` (harmless) |
| 7 | Video purchase | Admin: event + code + paid video → customer redeems code → /watch **Buy** | Video unlocks |
| 8 | Webhook signature | Razorpay → Webhooks → your webhook → deliveries | All **200**. If **400** `bad_signature`, see §8 issue A |
| 9 | Keys removed (sanity) | (optional, on a Preview) remove the keys | Pay shows "Online payments are not switched on yet. Please WhatsApp us" |

**Where to look:** Supabase → Table editor → `payments` and `bookings`; Razorpay → Payments and Webhooks; Vercel → Project → Logs (filter `razorpay`); Resend → Emails.

---

## 7. What customers see

| Moment | Message / screen |
|---|---|
| Keys not set | "Online payments are not switched on yet. Please WhatsApp us to pay." |
| Checkout script blocked/offline | "Could not load the payment window. Check your connection." |
| Payment fails in the popup | Razorpay's reason, or "Payment failed. You have not been charged." |
| Paid, but our confirmation call failed | "Payment not confirmed. Check your account before trying again." (the webhook usually completes it) |
| Bad signature | "We could not verify this payment. If money left your account, WhatsApp us your payment ID." |
| Nothing due | "Nothing is due on this booking right now." |

---

## 8. Known gaps and how to handle them

| # | Gap | What happens | What to do now | Possible later improvement |
|---|---|---|---|---|
| A | **Webhook raw body not yet proven on Vercel.** `readRaw()` checks `req.body` first; the `bodyParser: false` export is a Next.js convention, and Vercel may parse JSON bodies itself | If parsed, the signature can't be checked, so the webhook returns 400. Browser confirmation still works | **Check test #8.** If deliveries show 400, ask for the small fix (read the raw stream before touching `req.body`) | — |
| B | **Refunds not synced** | Refund in Razorpay dashboard; site still shows paid | Cancel or adjust the booking in `/admin-v4`; tell the customer | Handle `refund.processed` webhook |
| C | **Duplicate payment** (two tabs paying at once) | Second one is captured by Razorpay but refused by our DB; webhook gets 500 and Razorpay retries (alert emails) | Refund the duplicate in Razorpay; the retries stop once Razorpay gives up | Auto-refund on reconciliation failure |
| D | **Price changed mid-payment** for a video, or admin re-quotes while the customer has the popup open | DB refuses or the amount mismatches; needs reconciliation | Refund or record manually | — |
| E | **Abandoned orders** | `payments` rows stay `created` | Nothing; harmless | Periodic cleanup |
| F | **No invoices** | Email receipts only | Enable Razorpay invoices/receipts if GST invoices are needed | — |
| G | **Webhook failures alert** | Razorpay emails you if the webhook keeps failing and may disable it after ~24 h of failures | Keep the alert email monitored | — |

---

## 9. Operations runbook

**A customer says "I paid but it shows unpaid":**
1. Razorpay → Payments → search their email or phone → note the `pay_…` ID and status.
2. If **captured**: Supabase → `payments` → find the row by `razorpay_order_id`. If still `created`, the confirmation failed. Check Vercel logs and the webhook deliveries; use **Resend** on the webhook in Razorpay to re-deliver. If it still fails, record the payment in `/admin-v4 → Record payment`.
3. If **authorized** (not captured): auto-capture is off. Turn it on, then capture the payment manually in Razorpay, and the webhook will complete it.
4. If **failed**: the customer wasn't charged (bank may show a temporary hold that reverses).

**Refund:** Razorpay → Payments → the payment → **Refund** (full or partial). Then cancel or adjust the booking in `/admin-v4` and add an internal note.

**Daily/weekly check:** Razorpay → Webhooks → any failed deliveries? Razorpay → Settlements → payouts reaching the bank (T+2 working days typical).

---

## 10. Costs and timings (typical Razorpay India standard plan; confirm on your dashboard)
- About **2%** per domestic transaction (cards/netbanking/wallets) + 18% GST on the fee. UPI pricing can differ; check current rates.
- Settlement to the bank usually **T+2 working days**.
- Minimum charge amount: ₹1.

---

## 11. Quick summary: the only things left

1. ☐ Razorpay KYC submitted (policy pages already live)
2. ☐ Test mode: auto-capture ON → test keys → webhook secret → Vercel env → redeploy → webhook (`order.paid`, `payment.failed`) → run the test plan (especially **#5 and #8**)
3. ☐ KYC approved → Live mode: auto-capture ON → live keys → live webhook → Production env → redeploy → one real ₹ payment + refund
4. ☐ Tell admins: refunds are done in Razorpay **and** then adjusted in `/admin-v4`

When those boxes are ticked, the site takes real online payments end to end.

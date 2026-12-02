# Design Note: Automated Customer Confirmation (Phase Next)

> Status: **Design Only** — Not implemented in the current release to keep the existing spreadsheet schema and public Apps Script notification behavior unchanged.

## Objective
When the administrator changes a booking status in `/admin/` (for example `New` -> `Confirmed` or `Advance paid`), optionally notify the customer without requiring manual WhatsApp copy/paste.

## Current Manual Workflow (Preserved)
Today, `BookingDetailModal` provides a **WhatsApp Customer** button (`https://wa.me/<digits>?text=...`) that pre-fills a polite message including booking reference, match date, kick-off time, and ground so the administrator reviews and sends it manually.

## Recommended Future Architecture
1. **Channel Selection**:
   - **Email (Lowest operational cost):** Send via Apps Script `MailApp.sendEmail()` using customer `Email` (column Q in `Bookings`) when `notifyCustomer: true` is passed to `admin_updateBooking`.
   - **WhatsApp Business API (Optional):** Trigger templated WhatsApp confirmations through an approved BSP (e.g., Meta Cloud API / Interakt / AiSensy) from a server-side webhook after `admin_updateBooking` succeeds.
2. **Idempotency & Audit Trail**:
   - Track a boolean/timestamp column (or marker in `Internal notes` if avoiding schema edits) keyed by `operationId` + target `Status` so repeated retries never send duplicate notifications.
   - Record failures safely without rolling back the primary Google Sheet status update.
3. **Spreadsheet Compatibility**:
   - Never alter columns `A:T` of `Bookings` or `A:S` of `School & venue requests` used by `tools/build.py` and `server/utils/sheetsParser.ts`. Any new audit columns should only be appended beyond the final column (`>= U` / `>= T`) after updating `admin/Code.gs` `TABS` definitions in lockstep.

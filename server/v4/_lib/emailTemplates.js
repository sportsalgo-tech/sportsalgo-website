'use strict';

const TEMPLATE_CATALOG = [
  {
    key: 'bookingReceived',
    audience: 'customer',
    name: 'Booking Received',
    description: 'Sent to customer immediately when they submit a booking or event quote request.',
    variables: ['ref', 'name', 'service', 'date', 'ground', 'hours', 'amount'],
    defaultSubject: 'Booking request received · {{ref}}',
    defaultEyebrow: 'Request received',
    defaultTitle: 'Got it, {{name}}. We are on it.',
    defaultLead: 'We received your request for {{service}} on {{date}} at {{ground}}. We will check coordinator availability and email you payment details.',
    defaultCtaLabel: 'Track your booking',
  },
  {
    key: 'bookingConfirmed',
    audience: 'customer',
    name: 'Booking Confirmed (Advance Due)',
    description: 'Sent when admin confirms a slot and requests the 50% advance payment.',
    variables: ['ref', 'name', 'service', 'date', 'ground', 'hours', 'amount'],
    defaultSubject: 'Booking confirmed — pay the advance · {{ref}}',
    defaultEyebrow: 'Confirmed · {{ref}}',
    defaultTitle: 'Your slot is confirmed. Pay the advance to lock it in.',
    defaultLead: 'Good news: a coordinator is free for your match. Pay the 50% advance ({{amount}}) to lock the slot. We hold it for 24 hours.',
    defaultCtaLabel: 'Pay advance',
  },
  {
    key: 'paymentReceipt',
    audience: 'customer',
    name: 'Payment Receipt',
    description: 'Sent to customer when Razorpay or manual payment is recorded.',
    variables: ['ref', 'name', 'service', 'amount', 'purpose', 'payment_id'],
    defaultSubject: 'Payment received · {{amount}} · {{ref}}',
    defaultEyebrow: 'Receipt · {{ref}}',
    defaultTitle: 'Thank you. Payment received.',
    defaultLead: 'We received your {{purpose}} payment of {{amount}} ({{payment_id}}).',
    defaultCtaLabel: 'View booking',
  },
  {
    key: 'balanceDue',
    audience: 'customer',
    name: 'Balance Due',
    description: 'Sent when match footage is delivered and the remaining 50% balance is due.',
    variables: ['ref', 'name', 'service', 'date', 'ground', 'amount'],
    defaultSubject: 'Balance due · {{ref}}',
    defaultEyebrow: 'Balance due · {{ref}}',
    defaultTitle: 'Your match is ready. Pay the balance.',
    defaultLead: 'Your match footage is ready. Please pay the remaining balance of {{amount}} to complete your booking.',
    defaultCtaLabel: 'Pay balance',
  },
  {
    key: 'paymentReminder',
    audience: 'customer',
    name: 'Payment Reminder',
    description: 'Sent when admin triggers a payment reminder for an unpaid advance or balance.',
    variables: ['ref', 'name', 'service', 'date', 'ground', 'amount'],
    defaultSubject: 'Payment reminder · {{ref}}',
    defaultEyebrow: 'Reminder · {{ref}}',
    defaultTitle: 'Your slot is waiting. Pay the advance to keep it.',
    defaultLead: 'A quick reminder to complete your payment of {{amount}} for {{service}} on {{date}}.',
    defaultCtaLabel: 'Pay now',
  },
  {
    key: 'videoReady',
    audience: 'customer',
    name: 'Video Ready',
    description: 'Sent when match recording or highlights are published to the customer account.',
    variables: ['ref', 'name', 'video_title', 'date', 'ground'],
    defaultSubject: 'Video ready · {{video_title}}',
    defaultEyebrow: 'Match footage',
    defaultTitle: 'Your footage is ready. Press play.',
    defaultLead: 'Your video "{{video_title}}" is now available in your SportsAlgo account.',
    defaultCtaLabel: 'Watch now',
  },
  {
    key: 'codeRedeemed',
    audience: 'customer',
    name: 'Access Code Redeemed',
    description: 'Sent when a player or parent redeems a team/tournament access code.',
    variables: ['name', 'event_name', 'video_count'],
    defaultSubject: 'Unlocked · {{event_name}}',
    defaultEyebrow: 'Access unlocked',
    defaultTitle: 'Welcome to {{event_name}}. Your videos are unlocked.',
    defaultLead: 'You now have access to {{video_count}} video(s) for {{event_name}}.',
    defaultCtaLabel: 'Open my videos',
  },
  {
    key: 'bookingCancelled',
    audience: 'customer',
    name: 'Booking Cancelled',
    description: 'Sent when a booking is cancelled by admin with optional reason.',
    variables: ['ref', 'name', 'service', 'date', 'ground', 'reason'],
    defaultSubject: 'Booking cancelled · {{ref}}',
    defaultEyebrow: 'Cancelled · {{ref}}',
    defaultTitle: 'Booking cancelled.',
    defaultLead: 'Your booking {{ref}} for {{date}} has been cancelled. {{reason}}',
    defaultCtaLabel: 'Book another match',
  },
  {
    key: 'adminNewBooking',
    audience: 'admin',
    name: 'Admin Alert: New Booking',
    description: 'Sent to admin inbox when a customer submits a new booking.',
    variables: ['ref', 'name', 'email', 'phone', 'service', 'date', 'ground', 'amount'],
    defaultSubject: 'New booking · {{ref}} · {{name}}',
    defaultEyebrow: 'New booking request',
    defaultTitle: 'New booking: {{ref}}',
    defaultLead: '{{name}} requested {{service}} on {{date}} at {{ground}} (Est. {{amount}}).',
    defaultCtaLabel: 'Open in admin',
  },
  {
    key: 'adminPaymentReceived',
    audience: 'admin',
    name: 'Admin Alert: Payment Received',
    description: 'Sent to admin inbox when a customer completes a payment.',
    variables: ['ref', 'name', 'phone', 'amount', 'purpose', 'payment_id'],
    defaultSubject: 'Payment received · {{amount}} · {{name}}',
    defaultEyebrow: 'Payment',
    defaultTitle: 'Payment received: {{name}}',
    defaultLead: 'Received {{amount}} ({{purpose}}) from {{name}} · Razorpay ID: {{payment_id}}.',
    defaultCtaLabel: 'Open in admin',
  },
  {
    key: 'adminNewMessage',
    audience: 'admin',
    name: 'Admin Alert: Contact Message',
    description: 'Sent to admin inbox when a visitor submits the Contact form.',
    variables: ['name', 'email', 'phone', 'topic', 'message'],
    defaultSubject: 'Website message — {{topic}} · {{name}}',
    defaultEyebrow: 'Contact form',
    defaultTitle: 'New message: {{topic}}',
    defaultLead: '{{message}}',
    defaultCtaLabel: '',
  },
];

const CATALOG_MAP = Object.fromEntries(TEMPLATE_CATALOG.map((t) => [t.key, t]));

let _cache = null;
let _cacheAt = 0;
const CACHE_TTL_MS = 60000;

function invalidateOverridesCache() {
  _cache = null;
  _cacheAt = 0;
}

async function loadOverrides(db) {
  if (_cache && Date.now() - _cacheAt < CACHE_TTL_MS) return _cache;
  if (!db) return {};
  try {
    const { data, error } = await db.from('email_templates').select('*');
    if (error || !Array.isArray(data)) return _cache || {};
    const map = {};
    for (const row of data) {
      if (row && row.key) map[row.key] = row;
    }
    _cache = map;
    _cacheAt = Date.now();
    return map;
  } catch {
    return _cache || {};
  }
}

async function getOverrideForKey(db, key) {
  const map = await loadOverrides(db);
  return map[key] || null;
}

function interpolate(tpl, vars, escFn) {
  const v = vars || {};
  return String(tpl || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => {
    const val = v[k] == null ? '' : String(v[k]);
    return escFn ? escFn(val) : val;
  });
}

module.exports = {
  TEMPLATE_CATALOG,
  CATALOG_MAP,
  invalidateOverridesCache,
  loadOverrides,
  getOverrideForKey,
  interpolate,
};

/*
 * Shared server code for the SportsAlgo /api functions (Vercel, Node 18+).
 * Secrets come from Vercel → Project → Settings → Environment Variables (see HANDOVER.md §A).
 */
'use strict';
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const emails = require('./emails');
const emailTemplates = require('./emailTemplates');

// ───────────────────────── config
function env(name, fallback) {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}
const SITE = () => env('SITE_URL', 'https://sportsalgo.in').replace(/\/$/, '');

let _db, verifier;
function db() {
  if (!_db) {
    const url = env('SUPABASE_URL'), key = env('SUPABASE_SECRET_KEY');
    if (!url || !key?.startsWith('sb_secret_')) throw httpError(503, 'not_configured', 'Accounts are not switched on yet (SUPABASE_URL / SUPABASE_SECRET_KEY missing).');
    _db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return _db;
}

// ───────────────────────── http helpers
function httpError(status, code, message) {
  const e = new Error(message || code);
  e.status = status; e.code = code;
  return e;
}
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
async function readRaw(req) {
  if(typeof req.body==='string' || Buffer.isBuffer(req.body))return String(req.body);
  if (typeof req.rawBody === 'string' || Buffer.isBuffer(req.rawBody)) return String(req.rawBody);
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}
async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch (e) { throw httpError(400, 'bad_json'); } }
  const raw = await readRaw(req);
  try { return JSON.parse(raw || '{}'); } catch (e) { throw httpError(400, 'bad_json'); }
}
// Wrap a handler: JSON errors, method check.
function handler(methods, fn) {
  return async (req, res) => {
    try {
      if (methods && methods.indexOf(req.method) === -1) throw httpError(405, 'method_not_allowed');
      const out = await fn(req, res);
      if (!res.writableEnded) send(res, 200, out === undefined ? { ok: true } : out);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error('Request failed',status,/^[0-9A-Z]{5}$/.test(e.code)?e.code:'internal');
      if (!res.writableEnded) send(res, status, { error: e.code || 'server_error', message: status >= 500 ? (status===503?'Service not configured or unavailable. Please try again later.':'Something went wrong. Please try again.') : e.message });
    }
  };
}

// ───────────────────────── auth
const DEFAULT_ADMIN_EMAILS = [
  'sehgal.piyush.91@gmail.com',
  'sanidhya494@gmail.com',
  'bhomeruturaj@gmail.com',
];

function isApprovedAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  if (!email) return false;
  const rawList = env('ADMIN_ALLOWED_EMAILS', '');
  const list = rawList
    ? rawList.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_ADMIN_EMAILS;
  if (!list.includes(email)) return false;

  const hasVerifiedGoogleIdentity = Array.isArray(user?.identities)
    ? user.identities.some(
        (id) =>
          id?.provider === 'google' &&
          String(id?.identity_data?.email || email).trim().toLowerCase() === email
      )
    : user?.app_metadata?.provider === 'google';

  return Boolean(user?.email_confirmed_at && (hasVerifiedGoogleIdentity || !user?.identities));
}

// The browser sends the Supabase session token as "Authorization: Bearer <jwt>".
async function getUser(req, { required = true } = {}) {
  const h = req.headers.authorization || req.headers.Authorization || '';
  const jwt = /^Bearer ([^ ]+)$/i.exec(h)?.[1];
  if (!jwt || jwt.startsWith('sb_')) {
    if(required) throw httpError(401,'login_required','Please sign in with Google.');
    return null;
  }
  if(!verifier){
    const url=env('SUPABASE_URL'), key=env('SUPABASE_PUBLISHABLE_KEY');
    if(!url || !key?.startsWith('sb_publishable_')) throw httpError(503,'not_configured','Authentication is unavailable.');
    verifier=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  }
  const {data,error}=await verifier.auth.getUser(jwt);
  if(error || !data?.user) throw httpError(error?.status>=500?503:401,'login_required','Please sign in again.');
  const user=data.user;
  const approvedAdmin = isApprovedAdminUser(user);
  const lookup=()=>db().from('profiles').select('*').eq('id',user.id).maybeSingle();
  let result=await lookup();
  if(result.error) throw result.error;
  if(!result.data){
    const phone=user.phone?'+'+user.phone.replace(/^\+/,''):null;
    const insert=await db().from('profiles').upsert({
      id:user.id,phone,verified_phone:user.phone_confirmed_at?phone:null,
      email:user.email,auth_email:user.email,name:String(user.user_metadata?.full_name||user.user_metadata?.name||'').slice(0,80),
      is_admin:approvedAdmin
    },{onConflict:'id',ignoreDuplicates:true});
    if(insert.error) throw insert.error;
    result=await lookup();
    if(result.error || !result.data) throw result.error||new Error('Profile unavailable');
  }
  let profile=result.data;
  if(approvedAdmin && !profile.is_admin){
    const promoted=await db().from('profiles').update({is_admin:true}).eq('id',user.id).select('*').single();
    if(!promoted.error && promoted.data) profile=promoted.data;
  }
  return { user, profile };
}
async function requireAdmin(req) {
  const me = await getUser(req);
  if (!me.profile.is_admin) throw httpError(403, 'admins_only', 'This page is for SportsAlgo admins.');
  return me;
}

// ───────────────────────── email (Resend)
async function sendEmail(to, mail) {
  const key = env('RESEND_API_KEY');
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) return { skipped: 'no_recipient' };
  if (!key) { console.log('[email skipped: RESEND_API_KEY not set]'); return { skipped: 'not_configured' }; }
  let finalMail = mail;
  if (mail && mail._templateKey) {
    try {
      const ov = await emailTemplates.getOverrideForKey(db(), mail._templateKey);
      if (ov) finalMail = emails.renderWithOverride(mail, ov);
    } catch {}
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env('EMAIL_FROM', 'SportsAlgo Bookings <booking@sportsalgo.in>'),
        to: recipients,
        reply_to: env('EMAIL_REPLY_TO', 'sportsalgo.in@gmail.com'),
        subject: finalMail.subject, html: finalMail.html, text: finalMail.text
      })
    });
    if (!r.ok) {
      let errMsg = `Resend error (${r.status})`;
      try { const j = await r.json(); if (j && j.message) errMsg = j.message; } catch {}
      console.error('email failed', r.status, errMsg);
      return { ok: false, status: r.status, error: errMsg };
    }
    return { ok: true };
  } catch (e) { console.error('email error'); return { ok: false }; }
}
const adminInbox = () => env('ADMIN_EMAILS', 'sportsalgo.in@gmail.com').split(',').map((s) => s.trim()).filter(Boolean);

// ───────────────────────── Razorpay
function razorpayKeys() {
  const id = env('RAZORPAY_KEY_ID'), secret = env('RAZORPAY_KEY_SECRET');
  if (!id || !secret) throw httpError(503, 'payments_not_configured', 'Online payments are not switched on yet. Please WhatsApp us to pay.');
  return { id, secret };
}
async function razorpayCreateOrder(amountRupees, receipt, notes) {
  const k = razorpayKeys();
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(k.id + ':' + k.secret).toString('base64'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: Math.round(amountRupees * 100), currency: 'INR', receipt: String(receipt).slice(0, 40), notes: notes || {} })
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('razorpay order failed', r.status); throw httpError(502, 'payment_provider_error', 'Could not start the payment. Please try again.'); }
  return body;
}
function safeEqualHex(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8'), y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function verifyCheckoutSignature(orderId, paymentId, signature) {
  const { secret } = razorpayKeys();
  const expected = crypto.createHmac('sha256', secret).update(orderId + '|' + paymentId).digest('hex');
  return safeEqualHex(expected, signature);
}
function verifyWebhookSignature(rawBody, signature) {
  const secret = env('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualHex(expected, signature);
}

// ───────────────────────── bookings + payments
function newRef() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000); // IST
  const p = (n) => (n < 10 ? '0' : '') + n;
  return 'SA-' + p(d.getUTCDate()) + p(d.getUTCMonth() + 1) + '-' + (1000 + crypto.randomInt(9000));
}
// What the customer can pay right now on a booking.
function payable(b) {
  const total = b.total_amount || 0, paid = b.amount_paid || 0, rest = Math.max(0, total - paid);
  if (b.status === 'awaiting_advance') {
    const adv = Math.max(0, (b.advance_amount || 0) - paid);
    return adv > 0 ? { advance: adv, full: rest } : { full: rest };
  }
  if ((b.status === 'booked' || b.status === 'awaiting_balance') && rest > 0) return { balance: rest };
  return {};
}

// Mark a payment as paid exactly once, update the booking or unlock the video, send emails.
async function markPaid(orderId, paymentId) {
  const D = db();
  if(!/^pay_[a-zA-Z0-9]+$/.test(paymentId)) throw httpError(400,'bad_payment');
  const existing=await D.from('payments').select('*').eq('razorpay_order_id',orderId).single();
  if(existing.error) throw existing.error;
  if(existing.data.status==='paid'){
    if(existing.data.razorpay_payment_id!==paymentId) throw httpError(409,'payment_mismatch');
    return {already:true};
  }
  const keys=razorpayKeys();
  const response=await fetch('https://api.razorpay.com/v1/payments/'+paymentId,{
    headers:{Authorization:'Basic '+Buffer.from(keys.id+':'+keys.secret).toString('base64')}
  });
  if(!response.ok) throw httpError(502,'payment_lookup_failed');
  const receipt=await response.json();
  if(receipt.id!==paymentId || receipt.order_id!==orderId || receipt.status!=='captured' ||
     receipt.currency!=='INR' || receipt.amount!==existing.data.amount*100)
    throw httpError(409,'unconfirmed','Payment has not been confirmed.');
  const { data: rows, error } = await D.from('payments')
    .update({ status: 'paid', razorpay_payment_id: paymentId, paid_at: new Date().toISOString() })
    .eq('razorpay_order_id', orderId).neq('status', 'paid').select('*');
  if (error) throw error;
  const pay = rows && rows[0];
  if (!pay) return { already: true };
  return afterPaid(pay);
}

// Apply a paid payment (Razorpay or recorded by an admin): move the booking on, unlock, email.
async function afterPaid(pay) {
  const D = db();
  const { data: profile } = await D.from('profiles').select('*').eq('id', pay.user_id).single();

  if (pay.purpose === 'video') {
    const { data: video } = await D.from('videos').select('*').eq('id', pay.video_id).single();
    await sendEmail(profile.email, emails.paymentReceipt(pay, null, video));
    await sendEmail(adminInbox(), emails.adminPaymentReceived(pay, null, profile, video));
    return { pay };
  }

  const { data: b,error } = await D.from('bookings').select('*').eq('id',pay.booking_id).single();
  if(error) throw error;
  await sendEmail(profile.email, emails.paymentReceipt(pay, b));
  await sendEmail(adminInbox(), emails.adminPaymentReceived(pay, b, profile));
  if (b.status === 'completed' && b.total_amount > 0 && b.amount_paid >= b.total_amount) {
    const { data: vids } = await D.from('videos').select('*').eq('booking_id', b.id).eq('published', true);
    for (const v of vids || []) await sendEmail(profile.email, emails.videoReady(v, b));
  }
  return { pay, booking: b };
}

// ───────────────────────── video access
// Returns { access: 'full' | 'locked', reason, price } for one video and one user.
async function videoAccess(video, userId) {
  const D = db();
  if (!video.published || video.delivery_status === 'revoked' || video.delivery_status === 'draft') {
    return { access: 'none' };
  }
  const { data: ent } = await D.from('video_entitlements')
    .select('id, booking_id')
    .eq('video_id', video.id)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .maybeSingle();
  if (video.booking_id) {
    const { data: b } = await D.from('bookings').select('id, ref, user_id, status, total_amount, amount_paid').eq('id', video.booking_id).single();
    if (!b || (b.user_id !== userId && !ent)) return { access: 'none' };
    if (b.status === 'completed' && b.total_amount > 0 && b.amount_paid >= b.total_amount) return { access: 'full', ref: b.ref };
    return { access: 'locked', reason: 'balance_due', ref: b.ref, due: Math.max(0, (b.total_amount || 0) - (b.amount_paid || 0)) };
  }
  if (ent) return { access: 'full' };
  const { data: m } = await D.from('event_members').select('event_id').eq('event_id', video.event_id).eq('user_id', userId).maybeSingle();
  if (!m) return { access: 'none' };
  if (!video.price) return { access: 'full' };
  const { data: pur } = await D.from('video_purchases').select('video_id').eq('video_id', video.id).eq('user_id', userId).maybeSingle();
  return pur ? { access: 'full' } : { access: 'locked', reason: 'purchase', price: video.price };
}
function bunnyEmbed(videoRef) {
  const lib = env('BUNNY_LIBRARY_ID'), key = env('BUNNY_TOKEN_KEY');
  if (!lib) throw httpError(503, 'video_not_configured', 'Video hosting is not switched on yet.');
  const base = 'https://iframe.mediadelivery.net/embed/' + lib + '/' + encodeURIComponent(videoRef);
  if (!key) throw httpError(503,'video_not_configured');
  const expires = Math.floor(Date.now() / 1000) + 4 * 3600; // link works for 4 hours
  const token = crypto.createHash('sha256').update(key + videoRef + expires).digest('hex');
  return base + '?token=' + token + '&expires=' + expires + '&autoplay=false&preload=true';
}
const youtubeEmbed = (id) => 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?rel=0&modestbranding=1&playsinline=1';
function fullEmbed(v) { return v.provider === 'bunny' ? bunnyEmbed(v.full_ref) : youtubeEmbed(v.full_ref); }

// Public shape of a video for the browser (never includes full_ref).
function videoCard(v, acc, extra) {
  const thumb = v.thumbnail_url ||
    (v.teaser_youtube_id
      ? 'https://i.ytimg.com/vi/' + encodeURIComponent(v.teaser_youtube_id) + '/hqdefault.jpg'
      : (v.provider === 'youtube' && acc.access === 'full'
          ? 'https://i.ytimg.com/vi/' + encodeURIComponent(v.full_ref) + '/hqdefault.jpg'
          : null));
  return Object.assign({
    id: v.id, title: v.title, recorded_on: v.recorded_on, duration_label: v.duration_label,
    content_type: v.content_type || 'full_match',
    description: v.description || null,
    provider: v.provider || 'youtube',
    published_at: v.published_at || v.created_at || null,
    watch_url: acc.access === 'full' && v.provider === 'youtube' ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.full_ref) : null,
    price: v.price || 0, has_teaser: !!v.teaser_youtube_id,
    teaser_thumb: thumb,
    access: acc.access, reason: acc.reason || null, due: acc.due || null, ref: acc.ref || null
  }, extra || {});
}

module.exports = {
  __setDb: (fake) => { _db = verifier = fake; }, // tests only
  env, SITE, db, httpError, send, readRaw, readJson, handler,
  getUser, requireAdmin, sendEmail, adminInbox, emails,
  razorpayKeys, razorpayCreateOrder, verifyCheckoutSignature, verifyWebhookSignature,
  newRef, payable, markPaid, afterPaid, videoAccess, fullEmbed, youtubeEmbed, videoCard
};

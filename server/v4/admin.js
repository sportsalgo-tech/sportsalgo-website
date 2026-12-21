// /api/admin — everything the admin portal (Admin.dc.html) does. Admins only (profiles.is_admin = true).
//
// GET  ?view=overview                      counts + latest bookings
// GET  ?view=bookings&status=&q=           booking list
// GET  ?view=booking&ref=SA-…              one booking with customer, payments, videos
// GET  ?view=events                        events with codes, members and videos
// GET  ?view=payments                      latest payments
// GET  ?view=messages                      contact-form messages
// POST { action, … }                       see ACTIONS below
const C = require('./_lib/core');
const crypto = require('crypto');
const { handler, requireAdmin, db, httpError, readJson, sendEmail, emails } = C;

const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
const rupees = (v) => { const n = Math.round(Number(v)); if (!isFinite(n) || n < 0) throw httpError(400, 'bad_amount', 'Enter an amount in rupees.'); return n; };
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

async function bookingByRef(ref) {
  const { data } = await db().from('bookings').select('*').eq('ref', s(ref, 30)).maybeSingle();
  if (!data) throw httpError(404, 'not_found', 'Booking ' + ref + ' not found.');
  return data;
}
async function profileOf(id) { const { data } = await db().from('profiles').select('*').eq('id', id).single(); return data || {}; }
async function update(booking, patch) {
  const { data, error } = await db().from('bookings').update(patch).eq('id', booking.id).eq('amount_paid',booking.amount_paid).eq('status',booking.status).select('*').single();
  if (error) throw error; return data;
}
function makeCode(name) {
  const letters = String(name || 'SA').toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 4) || 'SA';
  const yy = String(new Date().getFullYear()).slice(2);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  let tail = ''; for (let i = 0; i < 10; i++) tail += alphabet[crypto.randomInt(alphabet.length)];
  return letters + '-' + yy + '-' + tail;
}

const VIEWS = {
  async overview() {
    const D = db();
    const { data: all } = await D.from('bookings').select('status, total_amount, amount_paid, created_at');
    const counts = {}; let paid = 0, outstanding = 0;
    (all || []).forEach((b) => {
      counts[b.status] = (counts[b.status] || 0) + 1;
      paid += b.amount_paid || 0;
      if (b.status !== 'cancelled' && b.total_amount) outstanding += Math.max(0, b.total_amount - (b.amount_paid || 0));
    });
    const { data: latest } = await D.from('bookings').select('*, profiles(name, phone)').order('created_at', { ascending: false }).limit(8);
    return { counts, paid, outstanding, latest: latest || [] };
  },
  async bookings(q) {
    let query = db().from('bookings').select('*, profiles(name, phone, email, team)').order('created_at', { ascending: false }).limit(200);
    if (q.status) query = query.eq('status', q.status);
    if (q.kind) query = query.eq('kind', q.kind);
    const { data, error } = await query;
    if (error) throw error;
    const term = s(q.q, 60).toLowerCase();
    const rows = term ? (data || []).filter((b) => [b.ref, b.ground, b.sport, b.profiles && b.profiles.name, b.profiles && b.profiles.phone, b.details && b.details.orgName].join(' ').toLowerCase().indexOf(term) !== -1) : data;
    return { bookings: rows || [] };
  },
  async booking(q) {
    const b = await bookingByRef(q.ref);
    const D = db();
    const [profile, { data: payments }, { data: videos }, { data: events }] = await Promise.all([
      profileOf(b.user_id),
      D.from('payments').select('*').eq('booking_id', b.id).order('created_at', { ascending: false }),
      D.from('videos').select('*').eq('booking_id', b.id).order('created_at'),
      D.from('events').select('id, name').eq('booking_id', b.id)
    ]);
    return { booking: b, profile:{...profile,...b.details?.contact}, payments: payments || [], videos: videos || [], events: events || [], payable: C.payable(b) };
  },
  async events() {
    const D = db();
    const [{ data: events }, { data: codes }, { data: videos }, { data: members }] = await Promise.all([
      D.from('events').select('*').order('created_at', { ascending: false }),
      D.from('access_codes').select('*').order('created_at', { ascending: false }),
      D.from('videos').select('*').not('event_id', 'is', null).order('created_at'),
      D.from('event_members').select('event_id')
    ]);
    return {
      events: (events || []).map((e) => Object.assign(e, {
        codes: (codes || []).filter((c) => c.event_id === e.id),
        videos: (videos || []).filter((v) => v.event_id === e.id),
        members: (members || []).filter((m) => m.event_id === e.id).length
      }))
    };
  },
  async payments() {
    const { data } = await db().from('payments').select('*, profiles(name, phone), bookings(ref), videos(title)').eq('status', 'paid').order('paid_at', { ascending: false }).limit(200);
    return { payments: data || [] };
  },
  async messages() {
    const { data } = await db().from('messages').select('*').order('created_at', { ascending: false }).limit(200);
    return { messages: data || [] };
  }
};

const ACTIONS = {
  // Confirm a team booking / send a quote for an event. Sets the price and emails the advance link.
  async confirm(a) {
    const b = await bookingByRef(a.ref);
    if (['requested', 'awaiting_advance'].indexOf(b.status) === -1) throw httpError(409, 'wrong_status', 'Only new or unpaid bookings can be confirmed or re-quoted.');
    if (b.amount_paid > 0) throw httpError(409, 'already_paid', 'A payment has already been made; change the price by recording a payment instead.');
    const total = rupees(a.total);
    if (total < 1) throw httpError(400, 'bad_amount', 'Enter the total in rupees.');
    const advance = a.advance === undefined || a.advance === '' ? Math.round(total / 2) : rupees(a.advance);
    if (advance > total) throw httpError(400, 'bad_amount', 'The advance cannot be more than the total.');
    const nb = await update(b, { status: 'awaiting_advance', total_amount: total, advance_amount: advance, admin_note: s(a.note, 600) || null, confirmed_at: new Date().toISOString() });
    const p = await profileOf(b.user_id);
    await sendEmail(p.email, emails.bookingConfirmed(nb));
    return { booking: nb };
  },
  async remind(a) {
    const b = await bookingByRef(a.ref);
    if (!Object.keys(C.payable(b)).length) throw httpError(409, 'nothing_due', 'Nothing is due on this booking.');
    const p = await profileOf(b.user_id);
    await sendEmail(p.email, emails.paymentReminder(b));
    return { booking: b };
  },
  // After the match: ask for the balance (or complete it if already paid in full).
  async mark_played(a) {
    const b = await bookingByRef(a.ref);
    if (b.status !== 'booked') throw httpError(409, 'wrong_status', 'Only booked (advance paid) matches can be marked as played.');
    const D = db();
    const p = await profileOf(b.user_id);
    const { data: vids } = await D.from('videos').select('*').eq('booking_id', b.id).eq('published', true);
    if ((b.amount_paid || 0) >= (b.total_amount || 0)) {
      const nb = await update(b, { status: 'completed', completed_at: new Date().toISOString() });
      for (const v of vids || []) await sendEmail(p.email, emails.videoReady(v, nb));
      return { booking: nb };
    }
    const nb = await update(b, { status: 'awaiting_balance' });
    await sendEmail(p.email, emails.balanceDue(nb, (vids || []).length > 0));
    return { booking: nb };
  },
  async cancel(a) {
    const b = await bookingByRef(a.ref);
    if (b.status === 'cancelled') return { booking: b };
    const nb = await update(b, { status: 'cancelled', internal_note: [b.internal_note, 'Cancelled: ' + s(a.reason, 300)].filter(Boolean).join('\n') });
    if (a.notify !== false) { const p = await profileOf(b.user_id); await sendEmail(p.email, emails.bookingCancelled(nb, s(a.reason, 300))); }
    return { booking: nb };
  },
  // A payment made outside Razorpay (cash, direct UPI, bank transfer).
  async record_payment(a) {
    const b = await bookingByRef(a.ref);
    const amount = rupees(a.amount);
    if (amount < 1) throw httpError(400, 'bad_amount', 'Enter the amount received.');
    const purpose = b.status === 'awaiting_advance' ? (amount >= (b.total_amount || 0) ? 'full' : 'advance') : 'balance';
    const method = s(a.method, 20) || 'manual';
    const { data: pay, error } = await db().from('payments').insert({
      user_id: b.user_id, booking_id: b.id, purpose, amount, status: 'paid', paid_at: new Date().toISOString(),
      razorpay_payment_id: 'manual-' + method.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Date.now()
    }).select('*').single();
    if (error) throw error;
    const r = await C.afterPaid(pay);
    return { booking: r.booking };
  },
  async note(a) {
    const b = await bookingByRef(a.ref);
    return { booking: await update(b, { internal_note: s(a.internal_note, 2000) }) };
  },

  // Videos: attach to a booking (ref) or an event (eventId).
  async add_video(a) {
    const D = db();
    const provider = a.provider === 'bunny' ? 'bunny' : 'youtube';
    const full = s(a.full_ref, 200).replace(/^.*(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{6,})[^\w-]?.*$/, '$1');
    if (!s(a.title, 160)) throw httpError(400, 'title_required', 'Give the video a title.');
    if (!full) throw httpError(400, 'video_required', provider === 'youtube' ? 'Paste the YouTube link or video ID.' : 'Paste the Bunny Stream video ID.');
    const teaser = s(a.teaser_youtube_id, 200).replace(/^.*(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{6,})[^\w-]?.*$/, '$1') || null;
    const row = {
      title: s(a.title, 160), provider, full_ref: full, teaser_youtube_id: teaser,
      price: a.price ? rupees(a.price) : null, recorded_on: isDate(a.recorded_on) ? a.recorded_on : null,
      duration_label: s(a.duration_label, 20) || null, published: a.published !== false
    };
    let b = null, ev = null;
    if (a.ref) { b = await bookingByRef(a.ref); row.booking_id = b.id; row.price = null; if (!row.recorded_on) row.recorded_on = b.match_date; }
    else if (a.eventId) { const r = await D.from('events').select('*').eq('id', a.eventId).single(); ev = r.data; if (!ev) throw httpError(404, 'not_found', 'Event not found.'); row.event_id = ev.id; }
    else throw httpError(400, 'target_required', 'Choose a booking or an event.');
    const { data: v, error } = await D.from('videos').insert(row).select('*').single();
    if (error) throw error;

    if (a.notify !== false && v.published) {
      if (b) {
        const p = await profileOf(b.user_id);
        if (b.status === 'completed') await sendEmail(p.email, emails.videoReady(v, b));
        else if (b.status === 'awaiting_balance') await sendEmail(p.email, emails.balanceDue(b, true));
      } else if (ev && !v.price) {
        const { data: mem } = await D.from('event_members').select('profiles(email)').eq('event_id', ev.id);
        for (const m of mem || []) if (m.profiles && m.profiles.email) await sendEmail(m.profiles.email, emails.videoReady(v, null, ev));
      }
    }
    return { video: v };
  },
  async update_video(a) {
    const patch = {};
    ['title', 'duration_label'].forEach((k) => { if (a[k] !== undefined) patch[k] = s(a[k], 160); });
    if (a.price !== undefined) patch.price = a.price === '' || a.price === null ? null : rupees(a.price);
    if (a.published !== undefined) patch.published = !!a.published;
    if (a.teaser_youtube_id !== undefined) patch.teaser_youtube_id = s(a.teaser_youtube_id, 40) || null;
    const { data, error } = await db().from('videos').update(patch).eq('id', a.id).select('*').single();
    if (error) throw error;
    return { video: data };
  },

  // Events + access codes
  async create_event(a) {
    if (!s(a.name, 120)) throw httpError(400, 'name_required', 'Give the event a name.');
    let bookingId = null;
    if (a.ref) bookingId = (await bookingByRef(a.ref)).id;
    const { data, error } = await db().from('events').insert({
      name: s(a.name, 120), organiser: s(a.organiser, 120) || null, venue: s(a.venue, 160) || null,
      event_date: isDate(a.event_date) ? a.event_date : null, booking_id: bookingId
    }).select('*').single();
    if (error) throw error;
    return { event: data };
  },
  async create_code(a) {
    const D = db();
    const { data: ev } = await D.from('events').select('*').eq('id', a.eventId).maybeSingle();
    if (!ev) throw httpError(404, 'not_found', 'Event not found.');
    let code = s(a.code, 40).toUpperCase().replace(/[^A-Z0-9-]/g, '');
    for (let i = 0; i < 5; i++) {
      const c = code || makeCode(ev.name);
      const { data, error } = await D.from('access_codes').insert({
        code: c, event_id: ev.id,
        max_uses: a.max_uses ? Math.max(1, parseInt(a.max_uses, 10)) : null,
        expires_at: isDate(a.expires_on) ? a.expires_on + 'T23:59:59+05:30' : null
      }).select('*').single();
      if (!error) return { code: data };
      if (error.code !== '23505' || code) throw error.code === '23505' ? httpError(409, 'code_taken', 'That code is already in use.') : error;
    }
    throw httpError(500, 'code_failed', 'Could not make a unique code. Try again.');
  },
  async toggle_code(a) {
    const { data, error } = await db().from('access_codes').update({ active: !!a.active }).eq('code', s(a.code, 40)).select('*').single();
    if (error) throw error;
    return { code: data };
  }
};

module.exports = handler(['GET', 'POST'], async (req) => {
  await requireAdmin(req);
  if (req.method === 'GET') {
    const q = req.query || {};
    const fn = Object.hasOwn(VIEWS,q.view||'overview') && VIEWS[q.view || 'overview'];
    if (!fn) throw httpError(400, 'unknown_view');
    return fn(q);
  }
  const a = await readJson(req);
  const fn = Object.hasOwn(ACTIONS,a.action) && ACTIONS[a.action];
  if (!fn) throw httpError(400, 'unknown_action');
  return fn(a);
});

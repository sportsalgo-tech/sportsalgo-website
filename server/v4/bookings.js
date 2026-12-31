// POST /api/bookings  → create a booking or event-quote request (Supabase login required)
// GET  /api/bookings  → my bookings, newest first
// GET  /api/bookings?ref=SA-…  → one booking with its payments, videos, and active live stream
const C = require('./_lib/core');
const { isStreamCurrentlyLive, validateLiveStreamUrl } = require('./_lib/media');
const push = require('./_lib/push');
const { calculateTeamEstimate, getActivePricing } = require('./_lib/pricing');
const { handler, getUser, db, httpError, readJson, sendEmail, adminInbox, emails } = C;

const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
const int = (v) => { const n = Math.round(Number(v)); return isFinite(n) && n >= 0 ? n : null; };
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

module.exports = handler(['GET', 'POST'], async (req) => {
  const me = await getUser(req);
  const D = db();

  if (req.method === 'GET') {
    const ref = req.query && req.query.ref;
    const nowMs = Date.now();

    if (!ref) {
      const { data, error } = await D.from('bookings').select('*').eq('user_id', me.user.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const rows = data || [];
      const bIds = rows.map((b) => b.id);
      const liveSet = new Set();
      if (bIds.length) {
        const { data: streams } = await D.from('live_streams').select('id, booking_id, status, starts_at, ends_at, ended_at').in('booking_id', bIds).eq('status', 'live');
        for (const st of streams || []) {
          if (isStreamCurrentlyLive(st, nowMs)) liveSet.add(st.booking_id);
        }
      }
      return {
        bookings: rows.map((b) => Object.assign(b, {
          internal_note: undefined,
          payable: C.payable(b),
          is_live: liveSet.has(b.id),
        })),
      };
    }

    const { data: b } = await D.from('bookings').select('*').eq('ref', ref).eq('user_id', me.user.id).maybeSingle();
    if (!b) throw httpError(404, 'not_found', 'We could not find that booking on your account.');

    const [{ data: pays }, { data: vids }, { data: streams }] = await Promise.all([
      D.from('payments').select('purpose, amount, status, razorpay_payment_id, paid_at, created_at').eq('booking_id', b.id).eq('status', 'paid').order('paid_at'),
      D.from('videos').select('*').eq('booking_id', b.id).eq('published', true).order('created_at'),
      D.from('live_streams').select('*').eq('booking_id', b.id).eq('status', 'live').order('starts_at', { ascending: false }),
    ]);

    const acc = b.status === 'completed' && b.total_amount > 0 && b.amount_paid >= b.total_amount
      ? { access: 'full', ref: b.ref }
      : { access: 'locked', reason: 'balance_due', ref: b.ref, due: Math.max(0, (b.total_amount || 0) - (b.amount_paid || 0)) };

    const activeStream = (streams || []).find((st) => isStreamCurrentlyLive(st, nowMs)) || null;
    let liveStream = null;
    if (activeStream) {
      const urlInfo = validateLiveStreamUrl(activeStream.provider, activeStream.playback_url);
      liveStream = {
        id: activeStream.id,
        title: activeStream.title,
        home_team: activeStream.home_team,
        away_team: activeStream.away_team,
        sport: activeStream.sport,
        venue: activeStream.venue,
        provider: activeStream.provider,
        starts_at: activeStream.starts_at,
        ends_at: activeStream.ends_at,
        watch_url: urlInfo.ok ? urlInfo.watchUrl : null,
        embed_url: urlInfo.ok ? urlInfo.embedUrl : null,
        embed_mode: urlInfo.ok ? urlInfo.embedMode : 'external_only',
        notification_message: 'Your game is now live!',
      };
    }

    const visibleVideos = (vids || [])
      .filter((v) => v.delivery_status !== 'revoked' && v.delivery_status !== 'draft')
      .map((v) => C.videoCard(v, acc));

    delete b.internal_note;
    return {
      booking: Object.assign(b, { payable: C.payable(b) }),
      payments: pays || [],
      videos: visibleVideos,
      live_stream: liveStream,
    };
  }

  // ── create
  if (!me.profile.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(me.profile.email || '') || !/^\+[1-9]\d{7,14}$/.test(me.profile.phone || '')) {
    throw httpError(403, 'profile_required', 'Complete your contact details before booking.');
  }
  const body = await readJson(req);
  if (body.kind === 'event' && (!Array.isArray(body.dates) || !body.dates.length || body.dates.length > 60 || body.dates.some((r) => !r || !isDate(r.date) || !(r.hours > 0 && r.hours <= 24)))) {
    throw httpError(400, 'bad_dates', 'Check all event dates and hours.');
  }
  if (body.kind !== 'event' && !(body.hours > 0 && body.hours <= 24)) throw httpError(400, 'bad_hours', 'Check booking duration.');
  const kind = body.kind === 'event' ? 'event' : 'team';
  const name = s(me.profile.name, 80), email = s(me.profile.email, 120).toLowerCase();
  if (!name) throw httpError(400, 'name_required', 'Please add your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'bad_email', 'Please check the email address.');
  if (body.consent !== true) throw httpError(400, 'consent_required', 'Please accept the terms to send the request.');

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: countError } = await D.from('bookings').select('id', { count: 'exact', head: true }).eq('user_id', me.user.id).gte('created_at', since);
  if (countError) throw countError;
  if ((count || 0) >= 8) throw httpError(429, 'too_many', 'You have sent a lot of requests today. Please WhatsApp us instead.');

  let row;
  if (kind === 'team') {
    const placeObj = body.place && typeof body.place === 'object'
      ? { name: s(body.place.name, 200), address: s(body.place.address, 300), lat: Number(body.place.lat) || null, lng: Number(body.place.lng) || null }
      : null;
    const groundStr = s(body.ground, 200);
    const hoursNum = Math.min(24, Math.max(0.5, Number(body.hours) || 1));
    const matchDateStr = isDate(body.date) ? body.date : null;
    const kickoffStr = s(body.kickoff, 10);
    const activePricing = await getActivePricing(db());
    const serverEst = calculateTeamEstimate({
      service: s(body.service, 60),
      sport: s(body.sport, 60),
      date: matchDateStr,
      kickoff: kickoffStr,
      hours: hoursNum,
      place: placeObj,
      ground: groundStr,
      pricing: activePricing,
    });
    row = {
      kind, service: s(body.service, 60), sport: s(body.sport, 60),
      match_date: matchDateStr, kickoff: kickoffStr,
      hours: hoursNum, ground: groundStr, map_pin: s(body.mapPin, 300) || null,
      estimated_total: serverEst ? serverEst.total : int(body.estimatedTotal),
      details: { rate: s(body.rate, 20), partnerGround: serverEst?.partnerGround || null, notes: s(body.notes, 2000), place: placeObj }
    };
    if (!row.match_date) throw httpError(400, 'date_required', 'Please pick a match date.');
  } else {
    const dates = (Array.isArray(body.dates) ? body.dates : []).slice(0, 60).map((r) => ({ date: isDate(r.date) ? r.date : null, hours: Math.min(24, Math.max(0.5, Number(r.hours) || 1)) }));
    const first = dates.map((r) => r.date).filter(Boolean).sort()[0] || null;
    row = {
      kind, service: s(body.service, 60), sport: s(body.sports, 200), match_date: first,
      hours: dates.reduce((a, r) => a + r.hours, 0), ground: s(body.venue, 200),
      details: { orgType: s(body.orgType, 40), orgName: s(body.orgName, 120), role: s(body.role, 80), contactName: name, event: s(body.event, 120), dates, notes: s(body.notes, 2000) }
    };
    if (!row.details.orgName) throw httpError(400, 'org_required', 'Please add the organisation name.');
  }
  row.user_id = me.user.id;
  if (!row.service || !row.ground || !row.match_date || !row.sport || (kind === 'team' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.kickoff))) {
    throw httpError(400, 'invalid_booking', 'Check the venue, date, service, sport and kickoff.');
  }
  row.details.contact = { name, email, phone: me.profile.phone, team: s(body.team, 80), whatsapp_ok: body.whatsapp_ok === true };
  row.details.consented_at = new Date().toISOString();
  if (body.requestId) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.requestId)) throw httpError(400, 'bad_request_id');
    row.request_id = body.requestId;
  }
  row.status = 'requested';

  let b, lastErr;
  for (let i = 0; i < 4 && !b; i++) {
    row.ref = C.newRef();
    const r = await D.from('bookings').insert(row).select('*').single();
    if (r.error) { lastErr = r.error; if (r.error.code !== '23505') break; } else b = r.data;
  }
  if (!b && lastErr?.code === '23505' && row.request_id) {
    const prior = await D.from('bookings').select('ref').eq('user_id', me.user.id).eq('request_id', row.request_id).single();
    if (prior.data) return { ref: prior.data.ref };
  }
  if (!b) throw lastErr;
  delete b.internal_note;

  const profile = Object.assign({}, me.profile, { name, email, team: s(body.team, 80) || me.profile.team, whatsapp_ok: body.whatsapp_ok === true });
  const dispatchTask = push.dispatchDueEvents(D, { limit: 5 }).catch((err) => {
    console.warn('[push] booking dispatch warning:', err?.message || 'failed');
  });
  try {
    const reqCtx = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
    if (reqCtx && typeof reqCtx.waitUntil === 'function') {
      reqCtx.waitUntil(dispatchTask);
    }
  } catch {
    // Non-Vercel runtime: bounded wait + durable outbox handles recovery
  }
  const pushPromise = Promise.race([
    dispatchTask,
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  await Promise.all([
    sendEmail(adminInbox(), emails.adminNewBooking(b, profile)),
    sendEmail(email, emails.bookingReceived(b, profile)),
    pushPromise,
  ]);
  return { ref: b.ref, booking: b };
});

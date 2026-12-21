// GET  /api/me  → the logged-in person's profile, dashboard summary, recent activity, and live notifications
// POST /api/me  → update permitted customer profile fields (never role/auth_email/verified_phone)
const { handler, getUser, db, httpError, readJson } = require('./_lib/core');
const { isStreamCurrentlyLive } = require('./_lib/media');

const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
const HIGHLIGHT_TYPES = new Set(['match_highlights', 'individual_highlights', 'team_highlights']);

module.exports = handler(['GET', 'POST'], async (req) => {
  const me = await getUser(req);
  const D = db();

  if (req.method === 'GET') {
    const profile = Object.assign({}, me.profile);
    if (!profile.avatar_url && (me.user.user_metadata?.avatar_url || me.user.user_metadata?.picture)) {
      profile.avatar_url = String(me.user.user_metadata.avatar_url || me.user.user_metadata.picture).slice(0, 500);
    }
    profile.email_verified = Boolean(me.user.email_confirmed_at || profile.auth_email);

    const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const nowMs = Date.now();

    const [
      { data: bookings },
      { data: payments },
      { data: memberships },
      { data: entitlements },
      { data: liveNotifs },
    ] = await Promise.all([
      D.from('bookings').select('id, ref, kind, status, service, sport, match_date, ground, total_amount, amount_paid, created_at, confirmed_at, completed_at').eq('user_id', me.user.id).order('created_at', { ascending: false }),
      D.from('payments').select('id, booking_id, video_id, purpose, amount, status, paid_at, created_at').eq('user_id', me.user.id).eq('status', 'paid').order('paid_at', { ascending: false }),
      D.from('event_members').select('event_id').eq('user_id', me.user.id),
      D.from('video_entitlements').select('video_id').eq('user_id', me.user.id).is('revoked_at', null),
      D.from('live_notifications').select('id, stream_id, booking_id, message, active, created_at').eq('user_id', me.user.id).eq('active', true).order('created_at', { ascending: false }),
    ]);

    const bList = bookings || [];
    const bIds = bList.map((b) => b.id);
    const eIds = (memberships || []).map((m) => m.event_id);
    const entVideoIds = (entitlements || []).map((e) => e.video_id);

    let allVideos = [];
    if (bIds.length || eIds.length || entVideoIds.length) {
      const queries = [];
      if (bIds.length) queries.push(D.from('videos').select('id, title, booking_id, event_id, content_type, published, delivery_status, published_at, created_at').in('booking_id', bIds));
      if (eIds.length) queries.push(D.from('videos').select('id, title, booking_id, event_id, content_type, published, delivery_status, published_at, created_at').in('event_id', eIds));
      if (entVideoIds.length) queries.push(D.from('videos').select('id, title, booking_id, event_id, content_type, published, delivery_status, published_at, created_at').in('id', entVideoIds));
      const res = await Promise.all(queries);
      const seen = new Set();
      for (const r of res) {
        for (const v of r.data || []) {
          if (!seen.has(v.id) && v.published && v.delivery_status !== 'revoked' && v.delivery_status !== 'draft') {
            seen.add(v.id);
            allVideos.push(v);
          }
        }
      }
    }

    const activeLiveNotifications = [];
    const streamIds = (liveNotifs || []).map((n) => n.stream_id);
    if (streamIds.length) {
      const { data: streams } = await D.from('live_streams').select('id, booking_id, title, home_team, away_team, sport, venue, provider, status, starts_at, ends_at, ended_at').in('id', streamIds);
      const streamMap = new Map((streams || []).map((s) => [s.id, s]));
      for (const n of liveNotifs || []) {
        const st = streamMap.get(n.stream_id);
        if (st && isStreamCurrentlyLive(st, nowMs)) {
          const bk = bList.find((b) => b.id === n.booking_id);
          activeLiveNotifications.push({
            id: n.id,
            stream_id: n.stream_id,
            booking_id: n.booking_id,
            booking_ref: bk ? bk.ref : null,
            message: n.message || 'Your game is now live!',
            title: st.title,
            starts_at: st.starts_at,
            ends_at: st.ends_at,
            created_at: n.created_at,
          });
        }
      }
    }

    const upcomingBookings = bList.filter((b) => b.status !== 'cancelled' && b.status !== 'completed' && (!b.match_date || b.match_date >= today)).length;
    const completedBookings = bList.filter((b) => b.status === 'completed').length;

    const availableVideos = allVideos.filter((v) => {
      if (!v.booking_id) return true;
      const b = bList.find((x) => x.id === v.booking_id);
      return b && b.status === 'completed' && (b.total_amount || 0) > 0 && (b.amount_paid || 0) >= b.total_amount;
    });
    const availableRecordings = availableVideos.filter((v) => !HIGHLIGHT_TYPES.has(v.content_type || 'full_match')).length;
    const availableHighlights = availableVideos.filter((v) => HIGHLIGHT_TYPES.has(v.content_type || 'full_match')).length;

    const activities = [];
    for (const b of bList) {
      if (b.created_at) {
        activities.push({
          type: 'booking_submitted',
          label: `Booking ${b.ref} submitted`,
          detail: [b.service, b.ground].filter(Boolean).join(' · '),
          ref: b.ref,
          timestamp: b.created_at,
        });
      }
      if (b.confirmed_at) {
        activities.push({
          type: 'booking_approved',
          label: `Booking ${b.ref} approved & quoted`,
          detail: b.total_amount ? `Total ₹${b.total_amount}` : null,
          ref: b.ref,
          timestamp: b.confirmed_at,
        });
      }
      if (b.completed_at) {
        activities.push({
          type: 'match_completed',
          label: `Match ${b.ref} completed`,
          detail: b.ground || null,
          ref: b.ref,
          timestamp: b.completed_at,
        });
      }
    }
    for (const p of payments || []) {
      if (p.paid_at || p.created_at) {
        const bk = bList.find((b) => b.id === p.booking_id);
        activities.push({
          type: 'payment_recorded',
          label: `Payment recorded (₹${p.amount})`,
          detail: bk ? `${bk.ref} · ${p.purpose}` : p.purpose,
          ref: bk ? bk.ref : null,
          timestamp: p.paid_at || p.created_at,
        });
      }
    }
    for (const v of allVideos) {
      const ts = v.published_at || v.created_at;
      if (ts) {
        const bk = bList.find((b) => b.id === v.booking_id);
        const isHl = HIGHLIGHT_TYPES.has(v.content_type || 'full_match');
        activities.push({
          type: isHl ? 'highlights_delivered' : 'coverage_delivered',
          label: isHl ? `Highlights delivered: ${v.title}` : `Match coverage delivered: ${v.title}`,
          detail: bk ? bk.ref : null,
          ref: bk ? bk.ref : null,
          timestamp: ts,
        });
      }
    }
    for (const ln of activeLiveNotifications) {
      activities.push({
        type: 'live_published',
        label: `Live stream published: ${ln.title}`,
        detail: ln.booking_ref || null,
        ref: ln.booking_ref || null,
        timestamp: ln.created_at,
      });
    }
    activities.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));

    return {
      profile,
      summary: {
        total_bookings: bList.length,
        upcoming_bookings: upcomingBookings,
        completed_bookings: completedBookings,
        available_recordings: availableRecordings,
        available_highlights: availableHighlights,
      },
      activities: activities.slice(0, 25),
      live_notifications: activeLiveNotifications,
    };
  }

  const body = await readJson(req);
  const patch = {};
  if (body.phone !== undefined) {
    const raw = String(body.phone || '').trim();
    if (raw === '') {
      patch.phone = null;
    } else {
      const digits = raw.replace(/[ ()-]/g, '');
      patch.phone = /^\d{10}$/.test(digits) ? '+91' + digits : digits;
      if (!/^\+[1-9]\d{7,14}$/.test(patch.phone)) {
        throw httpError(400, 'bad_phone', 'Enter a valid contact number with country code.');
      }
    }
  }
  if (body.name !== undefined) {
    patch.name = clean(body.name, 80);
    if (!patch.name) throw httpError(400, 'bad_name', 'Please add your name.');
  }
  if (body.email !== undefined) {
    const e = clean(body.email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw httpError(400, 'bad_email', 'Please check the email address.');
    patch.email = e;
  }
  if (body.team !== undefined) patch.team = clean(body.team, 80) || null;
  if (body.city !== undefined) patch.city = clean(body.city, 80) || null;
  if (body.preferred_sport !== undefined) patch.preferred_sport = clean(body.preferred_sport, 60) || null;
  if (body.club_or_academy !== undefined) patch.club_or_academy = clean(body.club_or_academy, 120) || null;
  if (body.customer_type !== undefined) patch.customer_type = clean(body.customer_type, 40) || null;
  if (body.whatsapp_ok !== undefined) patch.whatsapp_ok = body.whatsapp_ok === true;
  if (!Object.keys(patch).length) throw httpError(400, 'no_editable_fields');

  const { data, error } = await D.from('profiles').update(patch).eq('id', me.user.id).select('*').single();
  if (error) throw error;
  return { profile: data };
});

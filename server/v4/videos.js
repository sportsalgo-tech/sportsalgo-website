// GET /api/videos           → every video on my account (my bookings + events I joined with a code + direct entitlements)
// GET /api/videos?id=<uuid> → one video: the full player link if unlocked, otherwise the 1-minute teaser
const C = require('./_lib/core');
const { handler, getUser, db, httpError } = C;

const isActiveVideo = (v) => v && v.published && v.delivery_status !== 'revoked' && v.delivery_status !== 'draft';

module.exports = handler(['GET'], async (req) => {
  const me = await getUser(req);
  const D = db();
  const id = req.query && req.query.id;

  if (id) {
    const { data: v } = await D.from('videos').select('*').eq('id', id).maybeSingle();
    if (!v) throw httpError(404, 'not_found', 'Video not found.');
    const acc = await C.videoAccess(v, me.user.id);
    if (acc.access === 'none') throw httpError(403, 'no_access', 'This video is not on your account. If you have an access code, enter it in My account.');
    let context = null;
    if (v.event_id) { const { data: e } = await D.from('events').select('name, organiser, venue, event_date').eq('id', v.event_id).single(); context = { type: 'event', name: e && e.name, organiser: e && e.organiser }; }
    if (v.booking_id) context = { type: 'booking', ref: acc.ref || null };
    return {
      video: C.videoCard(v, acc, {
        context,
        embed: acc.access === 'full' ? C.fullEmbed(v) : null,
        teaser_embed: acc.access !== 'full' && v.teaser_youtube_id ? C.youtubeEmbed(v.teaser_youtube_id) + '&end=60' : null
      })
    };
  }

  const [{ data: myB }, { data: mem }, { data: ents }] = await Promise.all([
    D.from('bookings').select('id, ref, status, total_amount, amount_paid, match_date, ground').eq('user_id', me.user.id),
    D.from('event_members').select('event_id').eq('user_id', me.user.id),
    D.from('video_entitlements').select('video_id, booking_id').eq('user_id', me.user.id).is('revoked_at', null),
  ]);
  const bIds = (myB || []).map((b) => b.id), eIds = (mem || []).map((m) => m.event_id);
  const out = [];
  const seen = new Set();

  if (bIds.length) {
    const { data } = await D.from('videos').select('*').in('booking_id', bIds).eq('published', true);
    for (const v of data || []) {
      if (!isActiveVideo(v) || seen.has(v.id)) continue;
      seen.add(v.id);
      const b = myB.find((x) => x.id === v.booking_id);
      const acc = b.status === 'completed' && b.total_amount > 0 && b.amount_paid >= b.total_amount
        ? { access: 'full', ref: b.ref }
        : { access: 'locked', reason: 'balance_due', ref: b.ref, due: Math.max(0, (b.total_amount || 0) - (b.amount_paid || 0)) };
      out.push(C.videoCard(v, acc, { group: 'Your match', group_sub: b.ref }));
    }
  }
  if (eIds.length) {
    const [{ data: vids }, { data: evs }, { data: pur }] = await Promise.all([
      D.from('videos').select('*').in('event_id', eIds).eq('published', true),
      D.from('events').select('id, name, organiser').in('id', eIds),
      D.from('video_purchases').select('video_id').eq('user_id', me.user.id)
    ]);
    const bought = new Set((pur || []).map((p) => p.video_id));
    for (const v of vids || []) {
      if (!isActiveVideo(v) || seen.has(v.id)) continue;
      seen.add(v.id);
      const e = (evs || []).find((x) => x.id === v.event_id) || {};
      const acc = !v.price || bought.has(v.id) ? { access: 'full' } : { access: 'locked', reason: 'purchase', price: v.price };
      out.push(C.videoCard(v, acc, { group: e.name || 'Event', group_sub: e.organiser || '' }));
    }
  }
  const extraIds = (ents || []).map((e) => e.video_id).filter((vid) => !seen.has(vid));
  if (extraIds.length) {
    const { data: vids } = await D.from('videos').select('*').in('id', extraIds).eq('published', true);
    for (const v of vids || []) {
      if (!isActiveVideo(v) || seen.has(v.id)) continue;
      seen.add(v.id);
      out.push(C.videoCard(v, { access: 'full' }, { group: 'Shared with you', group_sub: '' }));
    }
  }

  out.sort((a, b) => String(b.recorded_on || '').localeCompare(String(a.recorded_on || '')));
  return { videos: out, events: eIds.length };
});

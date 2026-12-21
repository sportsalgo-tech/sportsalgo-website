// GET /api/live          → public discovery of active & scheduled streams (playback URLs only for authorized users)
// GET /api/live?id=<id>  → single stream detail with authorization & playback URL
const C = require('./_lib/core');
const { isStreamCurrentlyLive, isStreamScheduledUpcoming, validateLiveStreamUrl } = require('./_lib/media');
const { handler, getUser, db, httpError } = C;

function toPublicCard(stream, access, urlInfo) {
  const base = {
    id: stream.id,
    title: stream.title,
    home_team: stream.home_team || null,
    away_team: stream.away_team || null,
    sport: stream.sport || null,
    competition: stream.competition || null,
    venue: stream.venue || null,
    provider: stream.provider,
    visibility: stream.visibility,
    status: stream.status,
    provider_status: stream.provider_status || null,
    thumbnail_url: stream.thumbnail_url || (urlInfo?.thumbnailUrl || null),
    starts_at: stream.starts_at,
    ends_at: stream.ends_at,
    booking_id: stream.booking_id || null,
    event_id: stream.event_id || null,
    access,
  };
  if (access === 'granted' && urlInfo?.ok) {
    base.playback_url = urlInfo.normalizedUrl;
    base.watch_url = urlInfo.watchUrl;
    base.embed_url = urlInfo.embedUrl;
    base.embed_mode = urlInfo.embedMode;
  }
  return base;
}

async function resolveAccess(D, stream, me) {
  if (!me) return 'auth_required';
  if (me.profile?.is_admin) return 'granted';
  if (stream.visibility === 'authenticated_all') return 'granted';

  // booking_restricted
  if (stream.booking_id) {
    const { data: b } = await D.from('bookings').select('id, user_id').eq('id', stream.booking_id).maybeSingle();
    if (b && b.user_id === me.user.id) return 'granted';
  }
  if (stream.event_id) {
    const { data: mem } = await D.from('event_members').select('event_id').eq('event_id', stream.event_id).eq('user_id', me.user.id).maybeSingle();
    if (mem) return 'granted';
  }
  return 'restricted';
}

module.exports = handler(['GET'], async (req) => {
  const me = await getUser(req, { required: false });
  const D = db();
  const nowMs = Date.now();
  const serverTime = new Date(nowMs).toISOString();
  const id = req.query && req.query.id;

  if (id) {
    const { data: stream } = await D.from('live_streams').select('*').eq('id', id).maybeSingle();
    if (!stream || stream.status === 'draft' || stream.status === 'archived') {
      throw httpError(404, 'not_found', 'Live stream not found.');
    }
    const isLive = isStreamCurrentlyLive(stream, nowMs);
    const isSched = isStreamScheduledUpcoming(stream, nowMs);
    const access = isLive ? await resolveAccess(D, stream, me) : 'ended';
    const urlInfo = access === 'granted' ? validateLiveStreamUrl(stream.provider, stream.playback_url) : null;
    return {
      server_time: serverTime,
      stream: toPublicCard(stream, isSched ? 'scheduled' : access, urlInfo),
    };
  }

  const { data: rows, error } = await D.from('live_streams')
    .select('*')
    .in('status', ['live', 'scheduled'])
    .order('starts_at', { ascending: true });
  if (error) throw error;

  const active = [];
  const scheduled = [];

  for (const st of rows || []) {
    if (isStreamCurrentlyLive(st, nowMs)) {
      const access = await resolveAccess(D, st, me);
      const urlInfo = access === 'granted' ? validateLiveStreamUrl(st.provider, st.playback_url) : null;
      active.push(toPublicCard(st, access, urlInfo));
    } else if (isStreamScheduledUpcoming(st, nowMs)) {
      scheduled.push(toPublicCard(st, me ? 'scheduled' : 'auth_required', null));
    }
  }

  return {
    server_time: serverTime,
    authenticated: Boolean(me),
    active,
    scheduled,
  };
});

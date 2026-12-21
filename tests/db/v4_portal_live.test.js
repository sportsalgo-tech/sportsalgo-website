// Isolated PGlite end-to-end test for V4 Customer Portal, Video Delivery, and Live Streaming
const assert = require('assert');
const path = require('path');

Object.assign(process.env, {
  SITE_URL: 'https://sportsalgo.test',
  ADMIN_EMAILS: 'admin@sportsalgo.test',
});

const API = path.join(__dirname, '../..', 'server', 'v4');
const core = require(path.join(API, '_lib', 'core.js'));
const media = require(path.join(API, '_lib', 'media.js'));
const fake = require('./fake-supabase');

const U = {
  A: '0a000000-0000-4000-8000-00000000000a',
  B: '0b000000-0000-4000-8000-00000000000b',
  ADM: '0c000000-0000-4000-8000-00000000000c',
  GADM: '0d000000-0000-4000-8000-00000000000d',
};
const tokens = {
  tA: { id: U.A, email: 'arjun@test.com', phone: '919876543210' },
  tB: { id: U.B, email: 'other@test.com', phone: '919999911111' },
  tAdm: { id: U.ADM, email: 'admin@test.com', phone: '919205898007' },
  tGAdm: {
    id: U.GADM,
    email: 'sehgal.piyush.91@gmail.com',
    email_confirmed_at: '2026-12-21T00:00:00Z',
    app_metadata: { provider: 'google' },
  },
};
const sb = fake(null, tokens);
core.__setDb(sb);

async function call(file, { method = 'GET', token, query = {}, body } = {}) {
  const h = require(path.join(API, file));
  const req = {
    method,
    query,
    headers: token ? { authorization: 'Bearer ' + token } : {},
    body,
  };
  let raw = '';
  const res = {
    statusCode: 200,
    headers: {},
    writableEnded: false,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { raw = s; this.writableEnded = true; },
  };
  await h(req, res);
  return { status: res.statusCode, body: raw ? JSON.parse(raw) : null };
}

(async () => {
  const P = sb.pool;
  const sql = (file) => require('fs').readFileSync(path.resolve(__dirname, file), 'utf8');
  await P.exec(sql('supabase-auth-stub.sql'));
  await P.exec(sql('../../supabase/schema.sql').replace('create extension if not exists pgcrypto;', ''));
  for (const file of require('fs').readdirSync(path.resolve(__dirname, '../../supabase/migrations')).sort()) {
    await P.exec(sql('../../supabase/migrations/' + file));
  }
  await P.query(`insert into auth.users (id, phone, email) values ($1,$2,$3),($4,$5,$6),($7,$8,$9)`, [
    U.A, '919876543210', 'arjun@test.com',
    U.B, '919999911111', 'other@test.com',
    U.ADM, '919205898007', 'admin@test.com',
  ]);
  await P.query('update profiles set is_admin = true where id = $1', [U.ADM]);

  // 1. YouTube URL normalization & unsafe URL rejection
  assert.equal(media.parseYouTubeRef('https://www.youtube.com/watch?v=dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
  assert.equal(media.parseYouTubeRef('https://youtu.be/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
  assert.equal(media.parseYouTubeRef('https://www.youtube.com/embed/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
  assert.equal(media.parseYouTubeRef('https://www.youtube.com/live/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
  assert.equal(media.parseYouTubeRef('javascript:alert(1)'), null);
  assert.equal(media.parseYouTubeRef('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(media.validateLiveStreamUrl('xbotgo', 'https://live.xbotgo.com/watch/abc').ok, true);
  assert.equal(media.validateLiveStreamUrl('xbotgo', 'https://127.0.0.1/stream').ok, false);
  console.log('  ✓ 1. YouTube & Live URL validation / normalization passed');

  // 2. Profile creation, editing, and role-escalation prevention
  const me1 = await call('me.js', { token: 'tA' });
  assert.equal(me1.status, 200);
  assert.equal(me1.body.summary.total_bookings, 0);
  assert.equal(me1.body.activities.length, 0);

  const meUpd = await call('me.js', {
    method: 'POST',
    token: 'tA',
    body: {
      name: 'Arjun Sharma',
      phone: '9876543210',
      city: 'Gurugram',
      preferred_sport: 'Football',
      club_or_academy: 'NCR United',
      customer_type: 'Team / Captain',
      is_admin: true, // must be ignored!
    },
  });
  assert.equal(meUpd.status, 200);
  assert.equal(meUpd.body.profile.city, 'Gurugram');
  assert.equal(meUpd.body.profile.is_admin, false);
  console.log('  ✓ 2. Customer profile editing & role-escalation prevention passed');

  // 3. Booking + multiple videos + cross-customer isolation + revocation
  const bRes = await P.query(
    `insert into public.bookings (ref, user_id, kind, status, service, sport, match_date, kickoff, ground, total_amount, amount_paid)
     values ('SA-2112-9001', $1, 'team', 'completed', 'Coverage + Highlights', 'Football', '2026-12-21', '18:00', 'Turf Park', 4000, 4000)
     returning id`,
    [U.A]
  );
  const bookingId = bRes.rows[0].id;

  const v1 = (await P.query(
    `insert into public.videos (title, booking_id, provider, full_ref, content_type, published, delivery_status)
     values ('Full Match Recording', $1, 'youtube', 'dQw4w9WgXcQ', 'full_match', true, 'published') returning id`,
    [bookingId]
  )).rows[0].id;
  await P.query(
    `insert into public.videos (title, booking_id, provider, full_ref, content_type, published, delivery_status)
     values ('Match Highlights', $1, 'youtube', '9bZkp7q19f0', 'match_highlights', true, 'published')`,
    [bookingId]
  );

  const bDetailA = await call('bookings.js', { token: 'tA', query: { ref: 'SA-2112-9001' } });
  assert.equal(bDetailA.status, 200);
  assert.equal(bDetailA.body.videos.length, 2);

  // Customer B cannot access A's booking or video
  const bDetailB = await call('bookings.js', { token: 'tB', query: { ref: 'SA-2112-9001' } });
  assert.equal(bDetailB.status, 404);
  const vidB = await call('videos.js', { token: 'tB', query: { id: v1 } });
  assert.equal(vidB.status, 403);

  // Revoke video v1 -> disappears from A's booking & videos
  await P.query(`update public.videos set delivery_status = 'revoked', published = false where id = $1`, [v1]);
  const bDetailAfterRevoke = await call('bookings.js', { token: 'tA', query: { ref: 'SA-2112-9001' } });
  assert.equal(bDetailAfterRevoke.body.videos.length, 1);
  console.log('  ✓ 3. Multi-video delivery, cross-customer isolation, and revocation passed');

  // 4. Live streaming: public discovery hides restricted URL, authorized user gets it, notification & expiry
  const now = Date.now();
  const startsAt = new Date(now - 60000).toISOString();
  const endsAt = new Date(now + 120 * 60000).toISOString();
  const stRes = await P.query(
    `insert into public.live_streams (booking_id, title, home_team, away_team, sport, venue, provider, playback_url, visibility, status, starts_at, ends_at)
     values ($1, 'NCR United vs Delhi FC', 'NCR United', 'Delhi FC', 'Football', 'Turf Park', 'xbotgo', 'https://live.xbotgo.com/watch/match1', 'booking_restricted', 'live', $2, $3)
     returning id`,
    [bookingId, startsAt, endsAt]
  );
  const streamId = stRes.rows[0].id;
  await P.query(
    `insert into public.live_notifications (stream_id, booking_id, user_id, message, active)
     values ($1, $2, $3, 'Your game is now live!', true)`,
    [streamId, bookingId, U.A]
  );

  // Unauthenticated discovery: sees match, NO playback_url
  const anonLive = await call('live.js', {});
  assert.equal(anonLive.status, 200);
  assert.equal(anonLive.body.active.length, 1);
  assert.equal(anonLive.body.active[0].access, 'auth_required');
  assert.equal(anonLive.body.active[0].playback_url, undefined);

  // Unauthorized customer B: restricted, NO playback_url
  const bLive = await call('live.js', { token: 'tB' });
  assert.equal(bLive.body.active[0].access, 'restricted');
  assert.equal(bLive.body.active[0].playback_url, undefined);

  // Authorized customer A: granted + playback_url + booking live notification
  const aLive = await call('live.js', { token: 'tA' });
  assert.equal(aLive.body.active[0].access, 'granted');
  assert.equal(aLive.body.active[0].playback_url, 'https://live.xbotgo.com/watch/match1');

  const meLive = await call('me.js', { token: 'tA' });
  assert.equal(meLive.body.live_notifications.length, 1);
  assert.equal(meLive.body.live_notifications[0].message, 'Your game is now live!');

  // Simulate server-time expiry (ends_at in the past)
  await P.query(`update public.live_streams set ends_at = $2 where id = $1`, [streamId, new Date(now - 1000).toISOString()]);
  const expiredLive = await call('live.js', { token: 'tA' });
  assert.equal(expiredLive.body.active.length, 0);
  const meExpired = await call('me.js', { token: 'tA' });
  assert.equal(meExpired.body.live_notifications.length, 0);
  console.log('  ✓ 4. Live stream discovery, booking-restricted auth, notifications, and server expiry passed');

  // 5. Approved Gmail auto-grants both website profile and admin access
  await P.query(`insert into auth.users (id, email) values ($1, $2)`, [U.GADM, 'sehgal.piyush.91@gmail.com']);
  const gAdmMe = await call('me.js', { token: 'tGAdm' });
  assert.equal(gAdmMe.status, 200);
  assert.equal(gAdmMe.body.profile.is_admin, true);
  const gAdmAdmin = await call('admin.js', { token: 'tGAdm', query: { view: 'overview' } });
  assert.equal(gAdmAdmin.status, 200);
  const nonAdmAdmin = await call('admin.js', { token: 'tA', query: { view: 'overview' } });
  assert.equal(nonAdmAdmin.status, 403);
  console.log('  ✓ 5. Approved Gmail auto-admin access & non-admin denial passed');

  console.log('\nAll V4 Portal, Video Delivery & Live Streaming DB tests passed.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

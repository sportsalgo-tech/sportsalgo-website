// Isolated PGlite tests for Admin PWA VAPID Push Subscriptions & Transactional Outbox
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const API = path.join(__dirname, '../..', 'server', 'v4');
const core = require(path.join(API, '_lib', 'core.js'));
const push = require(path.join(API, '_lib', 'push.js'));
const fake = require('./fake-supabase');

const U = {
  CUST: '1a000000-0000-4000-8000-000000000001',
  ADM1: '1b000000-0000-4000-8000-000000000002',
  ADM2: '1c000000-0000-4000-8000-000000000003',
  REVOKED: '1d000000-0000-4000-8000-000000000004',
};

const tokens = {
  tCust: { id: U.CUST, email: 'cust@test.com', phone: '919876543210' },
  tAdm1: { id: U.ADM1, email: 'adm1@test.com', phone: '919205898001' },
  tAdm2: { id: U.ADM2, email: 'adm2@test.com', phone: '919205898002' },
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
  const sql = (file) => fs.readFileSync(path.resolve(__dirname, file), 'utf8');
  await P.exec(sql('supabase-auth-stub.sql'));
  await P.exec(sql('../../supabase/schema.sql').replace('create extension if not exists pgcrypto;', ''));
  for (const file of fs.readdirSync(path.resolve(__dirname, '../../supabase/migrations')).sort()) {
    await P.exec(sql('../../supabase/migrations/' + file));
  }

  await P.query(
    `insert into auth.users (id, email, phone) values ($1,$2,$3),($4,$5,$6),($7,$8,$9),($10,$11,$12)`,
    [
      U.CUST, 'cust@test.com', '919876543210',
      U.ADM1, 'adm1@test.com', '919205898001',
      U.ADM2, 'adm2@test.com', '919205898002',
      U.REVOKED, 'revoked@test.com', '919205898003',
    ]
  );
  await P.query(`update public.profiles set name='Customer', email='cust@test.com', phone='+919876543210' where id=$1`, [U.CUST]);
  await P.query(`update public.profiles set is_admin = true where id = any($1)`, [[U.ADM1, U.ADM2]]);
  await P.query(`update public.profiles set is_admin = false where id = $1`, [U.REVOKED]);

  // 1. Booking succeeds gracefully even when VAPID is NOT configured
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  const reqId = '11111111-1111-4111-8111-111111111111';
  const b1 = await call('bookings.js', {
    method: 'POST',
    token: 'tCust',
    body: {
      kind: 'team',
      service: 'Match Coverage',
      sport: 'Football',
      date: '2026-12-30',
      kickoff: '18:00',
      hours: 1.5,
      ground: 'Turf Park',
      consent: true,
      requestId: reqId,
    },
  });
  assert.equal(b1.status, 200);
  const evs1 = (await P.query(`select * from public.notification_events`)).rows;
  assert.equal(evs1.length, 1);
  assert.equal(evs1[0].event_type, 'BOOKING_CREATED');
  assert.equal(evs1[0].payload.ref, b1.body.ref);

  // Idempotent retry must NOT create duplicate event
  const b1Retry = await call('bookings.js', {
    method: 'POST',
    token: 'tCust',
    body: {
      kind: 'team',
      service: 'Match Coverage',
      sport: 'Football',
      date: '2026-12-30',
      kickoff: '18:00',
      hours: 1.5,
      ground: 'Turf Park',
      consent: true,
      requestId: reqId,
    },
  });
  assert.equal(b1Retry.status, 200);
  assert.equal((await P.query(`select count(*)::int as c from public.notification_events`)).rows[0].c, 1);

  // Ordinary booking UPDATE must NOT create a new event
  await P.query(`update public.bookings set status = 'awaiting_advance' where ref = $1`, [b1.body.ref]);
  assert.equal((await P.query(`select count(*)::int as c from public.notification_events`)).rows[0].c, 1);

  // Historical booking backfill (>15m ago) must NOT create a new event
  await P.query(
    `insert into public.bookings (ref, user_id, kind, status, service, sport, match_date, kickoff, ground, created_at)
     values ('SA-HIST-0001', $1, 'team', 'requested', 'Coverage', 'Football', '2026-01-01', '18:00', 'Old Ground', now() - interval '2 hours')`,
    [U.CUST]
  );
  assert.equal((await P.query(`select count(*)::int as c from public.notification_events`)).rows[0].c, 1);
  console.log('  ✓ 1. Transactional outbox trigger, idempotency, updates, and historical guard passed');

  // 2. Subscription registration, duplicate idempotency, and cross-admin reassignment guard
  const sub1 = await push.registerSubscription(sb, U.ADM1, {
    endpoint: 'https://fcm.googleapis.com/fcm/send/adm1-dev1',
    keys: { p256dh: 'BOr7_valid_p256dh_key_value_1234567890', auth: 'valid_auth_123456' },
    deviceLabel: 'Admin1 Pixel',
  });
  assert.equal(sub1.active, true);
  // Duplicate registration is idempotent
  const sub1Dup = await push.registerSubscription(sb, U.ADM1, {
    endpoint: 'https://fcm.googleapis.com/fcm/send/adm1-dev1',
    keys: { p256dh: 'BOr7_valid_p256dh_key_value_1234567890', auth: 'valid_auth_123456' },
  });
  assert.equal(sub1Dup.id, sub1.id);
  // Another admin cannot silently hijack active endpoint
  await assert.rejects(
    () =>
      push.registerSubscription(sb, U.ADM2, {
        endpoint: 'https://fcm.googleapis.com/fcm/send/adm1-dev1',
        keys: { p256dh: 'BOr7_valid_p256dh_key_value_1234567890', auth: 'valid_auth_123456' },
      }),
    { status: 409 }
  );
  // Register Admin 2 + Revoked Admin (inserted directly to verify dispatcher excludes revoked admin!)
  await push.registerSubscription(sb, U.ADM2, {
    endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/adm2-dev1',
    keys: { p256dh: 'BOr7_valid_p256dh_key_value_1234567890', auth: 'valid_auth_123456' },
  });
  await P.query(
    `insert into public.admin_push_subscriptions (user_id, endpoint, p256dh, auth, active)
     values ($1, 'https://fcm.googleapis.com/fcm/send/revoked-dev', 'BOr7_valid_p256dh_key_value_1234567890', 'valid_auth_123456', true)`,
    [U.REVOKED]
  );
  console.log('  ✓ 2. Subscription registration, idempotency, and ownership guard passed');

  // 3. Dispatcher: multi-admin delivery, revoked admin excluded, 410 expiry deactivation, retry scheduling
  process.env.VAPID_PUBLIC_KEY = 'B'.padEnd(65, 'A');
  process.env.VAPID_PRIVATE_KEY = 'P'.padEnd(43, 'B');
  process.env.VAPID_SUBJECT = 'mailto:admin@sportsalgo.in';

  const sentPayloads = [];
  push.__setSender(async (sub, payloadStr) => {
    const p = JSON.parse(payloadStr);
    // Ensure zero PII in push payload
    assert.equal(JSON.stringify(p).includes('cust@test.com'), false);
    assert.equal(JSON.stringify(p).includes('9876543210'), false);
    if (sub.endpoint.includes('adm2-dev1')) {
      const err = new Error('Gone');
      err.statusCode = 410;
      throw err;
    }
    sentPayloads.push({ endpoint: sub.endpoint, payload: p });
    return { statusCode: 201 };
  });

  const disp = await push.dispatchDueEvents(sb, { limit: 10 });
  assert.equal(disp.processed, 1);
  assert.equal(disp.sent, 1);
  assert.equal(disp.expired, 1);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].payload.url, `/admin/bookings?ref=${b1.body.ref}`);

  // Verify ADM2 expired subscription was deactivated
  const adm2Sub = (await P.query(`select active from public.admin_push_subscriptions where user_id = $1`, [U.ADM2])).rows[0];
  assert.equal(adm2Sub.active, false);

  // Verify expired lease recovery
  const b2 = await P.query(
    `insert into public.bookings (ref, user_id, kind, status, service, sport, match_date, kickoff, ground)
     values ('SA-LEASE-0001', $1, 'team', 'requested', 'Coverage', 'Football', '2026-12-31', '18:00', 'Lease Ground') returning id`,
    [U.CUST]
  );
  await P.query(
    `update public.notification_events set status='processing', lease_expires_at = now() - interval '5 minutes', claim_token = gen_random_uuid() where booking_id = $1`,
    [b2.rows[0].id]
  );
  const dispLease = await push.dispatchDueEvents(sb, { limit: 10 });
  assert.equal(dispLease.processed, 1);
  assert.equal(dispLease.sent, 1);
  console.log('  ✓ 3. Dispatcher multi-admin, revoked-admin exclusion, 410 deactivation, and lease recovery passed');

  console.log('\nAll Admin PWA Push DB & Outbox tests passed.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

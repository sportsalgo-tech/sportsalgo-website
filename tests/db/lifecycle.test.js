// Always isolated. No network database connection.
const assert = require('assert');
const crypto = require('crypto');
const path = require('path');

Object.assign(process.env, {
  SITE_URL: 'https://sportsalgo.test', RAZORPAY_KEY_ID: 'rzp_test_key', RAZORPAY_KEY_SECRET: 'sec_test', RAZORPAY_WEBHOOK_SECRET: 'whsec_test',
  RESEND_API_KEY: 're_test', ADMIN_EMAILS: 'admin@sportsalgo.test', BUNNY_LIBRARY_ID: '12345', BUNNY_TOKEN_KEY: 'bunnykey'
});

const API = path.join(__dirname, '../..', 'server', 'v4');
const core = require(path.join(API, '_lib', 'core.js'));
const fake = require('./fake-supabase');

const U = { A: '0a000000-0000-4000-8000-00000000000a', B: '0b000000-0000-4000-8000-00000000000b', ADM: '0c000000-0000-4000-8000-00000000000c', C: '0d000000-0000-4000-8000-00000000000d' };
const tokens = {
  tA: { id: U.A, phone: '919876543210' }, tB: { id: U.B, phone: '919999911111' },
  tAdm: { id: U.ADM, phone: '919205898007' }, tC: { id: U.C, phone: '918888800000' }
};
const sb = fake(null, tokens);
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SECRET_KEY;
delete process.env.SUPABASE_PUBLISHABLE_KEY;
assert.throws(()=>core.db(),{code:'not_configured'});


// ── stubs
const sent = []; let orderN = 0;
global.fetch = async (url, opts) => {
  if(url.includes('/v1/payments/')){
    const id=url.split('/').pop();
    return {ok:true,json:async()=>({id,order_id:'order_T'+id.slice(4),amount:id==='pay_3'?19900:160000,currency:'INR',status:'captured'})};
  }
  const body = JSON.parse(opts.body || '{}');
  if (url.indexOf('resend.com') !== -1) { sent.push({ to: body.to.join(','), subject: body.subject }); return { ok: true, json: async () => ({}), text: async () => '' }; }
  if (url.indexOf('razorpay.com/v1/orders') !== -1) { orderN++; return { ok: true, json: async () => ({ id: 'order_T' + orderN, amount: body.amount, currency: 'INR' }) }; }
  throw new Error('unexpected fetch ' + url);
};

// ── call a handler like Vercel would
async function call(file, { method = 'GET', token, query = {}, body, headers = {} } = {}) {
  const h = require(path.join(API, file));
  const hdrs = Object.assign({}, headers, token ? { authorization: 'Bearer ' + token } : {});
  // Like Vercel: a raw text body arrives as a readable stream; JSON bodies are pre-parsed objects.
  const req = typeof body === 'string' ? Object.assign(require('stream').Readable.from([Buffer.from(body)]), { method, query, headers: hdrs }) : { method, query, headers: hdrs, body };
  let raw = '';
  const res = { statusCode: 200, headers: {}, writableEnded: false, setHeader(k, v) { this.headers[k] = v; }, end(s) { raw = s; this.writableEnded = true; } };
  await h(req, res);
  return { status: res.statusCode, body: raw ? JSON.parse(raw) : null };
}
const checkoutSig = (o, p) => crypto.createHmac('sha256', 'sec_test').update(o + '|' + p).digest('hex');
const mails = (needle) => sent.filter((m) => m.subject.indexOf(needle) !== -1);
let step = 0; const ok = (msg) => console.log('  ✓ ' + (++step) + '. ' + msg);

(async () => {
  assert.equal((await call('me.js',{token:'invalid'})).status,503);
  assert.equal((await call('me.js',{token:'sb_publishable_test'})).status,401);
  core.__setDb(sb);
  ok('missing configuration and project keys fail closed');
  const P = sb.pool;
  const sql = file => require('fs').readFileSync(path.resolve(__dirname,file),'utf8');
  await P.exec(sql('supabase-auth-stub.sql'));
  await P.exec(sql('../../supabase/schema.sql').replace('create extension if not exists pgcrypto;', ''));
  for(const file of require('fs').readdirSync(path.resolve(__dirname,'../../supabase/migrations')).sort())
    await P.exec(sql('../../supabase/migrations/'+file));
  await P.query(`insert into auth.users (id, phone) values ($1,$2),($3,$4),($5,$6),($7,$8)`, [U.A, '919876543210', U.B, '919999911111', U.ADM, '919205898007', U.C, '918888800000']);
  await P.query('update profiles set is_admin = true, name = $2, email = $3 where id = $1', [U.ADM, 'Admin', 'adm@sportsalgo.test']);

  // ── team booking
  let r = await call('bookings.js', { method: 'POST', body: { kind: 'team', name: 'Arjun' } });
  assert.strictEqual(r.status, 401); ok('booking without login is refused (401)');

  await P.query("update profiles set name='Ritu' where id=$1",[U.C]);
  await P.query("update auth.users set phone=null,email='arjun@example.com' where id=$1",[U.A]);
  await P.query("update profiles set phone=null where id=$1",[U.A]);
  tokens.tA={id:U.A,email:'arjun@example.com'};
  assert.equal((await call('me.js',{token:'expired'})).status,401);
  const saved=await call('me.js',{method:'POST',token:'tA',body:{name:'Arjun Sharma',email:'arjun@example.com',phone:'9876543210',is_admin:true}});
  assert.equal(saved.status,200);
  const google=(await P.query('select * from profiles where id=$1',[U.A])).rows[0];
  assert.equal(google.is_admin,false); assert.equal(google.verified_phone,null);
  assert.equal(google.auth_email,'arjun@example.com');
  for(const role of ['anon','authenticated']){
    await P.exec('set role '+role);
    await assert.rejects(P.query('select internal_note from bookings'));
    await assert.rejects(P.query('select * from videos'));
    await assert.rejects(P.query("select public.redeem_code('test',$1)",[U.A]),/permission denied/);
    await P.exec('reset role');
  }
  ok('Google contact, invalid token, role and direct access restrictions');
  const bookingBody = { requestId:crypto.randomUUID(),user_id:U.B,kind: 'team', service: 'Coverage + Highlights', sport: 'Football', date: '2026-12-13', kickoff: '18:30', hours: 2, ground: 'Claygrounds, Faridabad', estimatedTotal: 3200, rate: 'Peak', name: 'Arjun Sharma', team: 'Rohini Rangers', email: 'arjun@example.com', notes: 'Pitch 2', consent: true, whatsapp_ok: true };
  r = await call('bookings.js', { method: 'POST', token: 'tA', body: Object.assign({}, bookingBody, { consent: false }) });
  assert.strictEqual(r.status, 400); ok('booking without consent is refused');
  r = await call('bookings.js', { method: 'POST', token: 'tA', body: bookingBody });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); const ref = r.body.ref;
  assert.equal((await call('bookings.js',{method:'POST',token:'tA',body:bookingBody})).body.ref,ref);
  assert.equal((await P.query('select user_id from bookings')).rows[0].user_id,U.A);
  ok('retry returns same booking and ignores forged owner');
  assert.match(ref, /^SA-\d{4}-\d{4}$/);
  assert.strictEqual(mails('New booking — ' + ref)[0].to, 'admin@sportsalgo.test');
  assert.strictEqual(mails('Booking request received — ' + ref)[0].to, 'arjun@example.com');
  ok('booking saved as ' + ref + '; emailed to SportsAlgo first, then the customer');
  const prof = (await P.query('select name, email, phone from profiles where id=$1', [U.A])).rows[0];
  assert.deepStrictEqual(prof, { name: 'Arjun Sharma', email: 'arjun@example.com', phone: '+919876543210' }); ok('unverified contact saved, name and email saved');

  r = await call('pay.js', { method: 'POST', token: 'tA', body: { ref } });
  assert.strictEqual(r.status, 409); ok('nothing payable before SportsAlgo confirms');

  r = await call('admin.js', { method: 'POST', token: 'tA', body: { action: 'confirm', ref, total: 3200 } });
  assert.strictEqual(r.status, 403); ok('customer cannot use admin actions (403)');

  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'confirm', ref, total: 3200, note: 'See you at pitch 2' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.booking.status, 'awaiting_advance'); assert.strictEqual(r.body.booking.advance_amount, 1600);
  assert.strictEqual(mails('Booking confirmed — pay the advance').length, 1); ok('admin confirms ₹3,200 → advance ₹1,600 emailed');

  r = await call('bookings.js', { token: 'tB', query: { ref } });
  assert.strictEqual(r.status, 404); ok("another customer cannot see Arjun's booking");

  // ── advance via checkout + verify
  r = await call('pay.js', { method: 'POST', token: 'tA', body: { ref, purpose: 'advance', amount: 1 } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.amount, 160000);
  const o1 = r.body.order_id; ok('advance order created for ₹1,600 (amount from the server, not the browser)');
  r = await call('pay-verify.js', { method: 'POST', token: 'tA', body: { razorpay_order_id: o1, razorpay_payment_id: 'pay_1', razorpay_signature: 'nope' } });
  assert.strictEqual(r.status, 400); ok('forged payment signature rejected');
  r = await call('pay-verify.js', { method: 'POST', token: 'tA', body: { razorpay_order_id: o1, razorpay_payment_id: 'pay_1', razorpay_signature: checkoutSig(o1, 'pay_1') } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.status, 'booked');
  assert.strictEqual(mails('Payment received — ₹1,600').length, 1); assert.strictEqual(mails('Payment in — ₹1,600').length, 1);
  ok('advance paid → booked; receipt to customer, alert to SportsAlgo');

  const raw1 = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: o1 } }, payment: { entity: { id: 'pay_1', order_id: o1 } } } });
  r = await call('razorpay-webhook.js', { method: 'POST', body: raw1, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', 'whsec_test').update(raw1).digest('hex') } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await P.query('select amount_paid from bookings where ref=$1', [ref])).rows[0].amount_paid, 1600);
  assert.strictEqual(mails('Payment received — ₹1,600').length, 1); ok('duplicate webhook for the same payment changes nothing');
  r = await call('razorpay-webhook.js', { method: 'POST', body: raw1, headers: { 'x-razorpay-signature': 'bad' } });
  assert.strictEqual(r.status, 400); ok('webhook with a bad signature rejected');

  // ── video attached before the balance
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'add_video', ref, title: 'Rohini Rangers vs Dwarka United', provider: 'youtube', full_ref: 'https://youtu.be/AbCdEfGhIjK?si=x', teaser_youtube_id: 'https://www.youtube.com/watch?v=TeAsEr12345&t=3' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.video.full_ref, 'AbCdEfGhIjK'); assert.strictEqual(r.body.video.teaser_youtube_id, 'TeAsEr12345');
  const vidA = r.body.video.id; ok('admin attaches the YouTube video (links cleaned to IDs)');
  r = await call('videos.js', { token: 'tA', query: { id: vidA } });
  assert.strictEqual(r.body.video.access, 'locked'); assert.strictEqual(r.body.video.embed, null); assert.ok(r.body.video.teaser_embed.indexOf('TeAsEr12345') !== -1);
  assert.ok(JSON.stringify(r.body).indexOf('AbCdEfGhIjK') === -1); ok('video locked until fully paid: teaser only, full YouTube ID never sent');

  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'mark_played', ref } });
  assert.strictEqual(r.body.booking.status, 'awaiting_balance'); assert.strictEqual(mails('Your match video is ready — ' + ref).length, 1);
  ok('marked played → balance ₹1,600 requested, "video ready, pay to unlock" email');

  // ── balance via webhook only (visitor closed the tab)
  r = await call('pay.js', { method: 'POST', token: 'tA', body: { ref } });
  assert.strictEqual(r.body.amount, 160000); const o2 = r.body.order_id;
  const raw2 = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: o2 } }, payment: { entity: { id: 'pay_2', order_id: o2 } } } });
  r = await call('razorpay-webhook.js', { method: 'POST', body: raw2, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', 'whsec_test').update(raw2).digest('hex') } });
  const bA = (await P.query('select status, amount_paid from bookings where ref=$1', [ref])).rows[0];
  assert.deepStrictEqual(bA, { status: 'completed', amount_paid: 3200 });
  assert.strictEqual(mails('Your video is ready — Rohini Rangers').length, 1); ok('balance paid via webhook → completed, "your video is ready" email');
  r = await call('videos.js', { token: 'tA', query: { id: vidA } });
  assert.strictEqual(r.body.video.access, 'full'); assert.ok(r.body.video.embed.indexOf('youtube-nocookie.com/embed/AbCdEfGhIjK') !== -1); ok('full video plays once everything is paid');
  r = await call('videos.js', { token: 'tB', query: { id: vidA } });
  assert.strictEqual(r.status, 403); ok("other people cannot open Arjun's video");

  // ── event + access code + paid video
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'create_event', name: 'GPL Winter League', organiser: 'Gurugram Pro League', venue: 'Gallant Play Arena', event_date: '2026-12-20' } });
  const evId = r.body.event.id;
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'create_code', eventId: evId, max_uses: 1 } });
  const code = r.body.code.code; assert.match(code, /^GWL-\d{2}-[A-Z2-9]{10}$/); ok('event created, access code ' + code + ' (1 use)');
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'add_video', eventId: evId, title: 'Final: Lions vs Tigers', provider: 'bunny', full_ref: 'bunny-vid-1', teaser_youtube_id: 'TeAsEr99999', price: 199 } });
  const paidVid = r.body.video.id;
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'add_video', eventId: evId, title: 'Group stage highlights', provider: 'youtube', full_ref: 'FrEeVid1234' } });
  const freeVid = r.body.video.id; ok('one paid (₹199, Bunny) and one free video added to the event');

  r = await call('videos.js', { token: 'tB', query: { id: freeVid } });
  assert.strictEqual(r.status, 403); ok('event videos hidden before the code is entered');
  await P.query('update profiles set email=$2, name=$3 where id=$1', [U.B, 'priya@example.com', 'Priya']);
  r = await call('redeem.js', { method: 'POST', token: 'tB', body: { code: ' ' + code.toLowerCase() + ' ' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.videos, 2);
  assert.strictEqual(mails('You now have access to GPL Winter League').length, 1); ok('Priya enters the code (any case/spaces) → access + email');
  r = await call('redeem.js', { method: 'POST', token: 'tC', body: { code } });
  assert.strictEqual(r.status, 400); assert.strictEqual(r.body.error, 'code_used_up'); ok('second person blocked: code used up');
  r = await call('redeem.js', { method: 'POST', token: 'tC', body: { code: 'NOPE-26-XXXX' } });
  assert.strictEqual(r.body.error, 'invalid_code'); ok('wrong code gives a clear message');

  r = await call('videos.js', { token: 'tB' });
  const byId = Object.fromEntries(r.body.videos.map((v) => [v.id, v]));
  assert.strictEqual(byId[freeVid].access, 'full'); assert.strictEqual(byId[paidVid].access, 'locked'); assert.strictEqual(byId[paidVid].price, 199);
  ok('free event video open; paid one locked at ₹199 with teaser');
  r = await call('videos.js', { token: 'tB', query: { id: paidVid } });
  assert.strictEqual(r.body.video.embed, null); assert.ok(r.body.video.teaser_embed.indexOf('TeAsEr99999') !== -1 && r.body.video.teaser_embed.indexOf('end=60') !== -1); ok('paid video shows the 1-minute teaser only');

  r = await call('pay.js', { method: 'POST', token: 'tB', body: { videoId: paidVid } });
  assert.strictEqual(r.body.amount, 19900); const o3 = r.body.order_id;
  r = await call('pay-verify.js', { method: 'POST', token: 'tA', body: { razorpay_order_id: o3, razorpay_payment_id: 'pay_3', razorpay_signature: checkoutSig(o3, 'pay_3') } });
  assert.strictEqual(r.status, 404); ok("someone else can't claim Priya's payment");
  r = await call('pay-verify.js', { method: 'POST', token: 'tB', body: { razorpay_order_id: o3, razorpay_payment_id: 'pay_3', razorpay_signature: checkoutSig(o3, 'pay_3') } });
  assert.strictEqual(r.status, 200);
  r = await call('videos.js', { token: 'tB', query: { id: paidVid } });
  assert.strictEqual(r.body.video.access, 'full');
  assert.match(r.body.video.embed, /^https:\/\/iframe\.mediadelivery\.net\/embed\/12345\/bunny-vid-1\?token=[a-f0-9]{64}&expires=\d+/);
  assert.strictEqual(mails('Payment received — ₹199').length, 1); ok('₹199 paid → unlocked; Bunny link signed and expiring; receipt sent');
  r = await call('pay.js', { method: 'POST', token: 'tB', body: { videoId: paidVid } });
  assert.strictEqual(r.status, 409); ok('cannot pay twice for the same video');

  // ── event quote + offline payment
  await P.query('update profiles set email=$2 where id=$1', [U.C, 'ritu@dps.example']);
  r = await call('bookings.js', { method: 'POST', token: 'tC', body: { kind: 'event', orgType: 'School', orgName: 'DPS Rohini', venue: 'DPS Rohini', role: 'Sports coordinator', name: 'Ritu', email: 'ritu@dps.example', service: 'Coverage + Highlights', sports: 'Football, Badminton', event: 'Sports Meet', dates: [{ date: '2027-01-11', hours: 6 }, { date: '2027-01-10', hours: 6 }], consent: true } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); const ref2 = r.body.ref;
  assert.strictEqual(r.body.booking.match_date, '2027-01-10'); assert.strictEqual(Number(r.body.booking.hours), 12);
  assert.strictEqual(mails('New quote request — ' + ref2).length, 1); ok('school request saved (first date + total hours), emailed to SportsAlgo');
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'confirm', ref: ref2, total: 18000, advance: 5000, note: 'Two camera setups' } });
  assert.strictEqual(mails('Your SportsAlgo quote').length, 1); ok('quote ₹18,000 sent with a custom ₹5,000 advance');
  r = await call('admin.js', { method: 'POST', token: 'tAdm', body: { action: 'record_payment', ref: ref2, amount: 5000, method: 'UPI' } });
  assert.strictEqual(r.body.booking.status, 'booked'); ok('UPI paid outside the site → admin records it → booked');
  r = await call('pay.js', { method: 'POST', token: 'tC', body: { ref: ref2 } });
  assert.strictEqual(r.body.amount, 1300000); ok('balance ₹13,000 can be paid early, before the event');

  r = await call('admin.js', { token: 'tAdm', query: { view: 'overview' } });
  assert.strictEqual(r.body.paid, 3200 + 5000); assert.strictEqual(r.body.outstanding, 13000); ok('admin overview: ₹8,200 received, ₹13,000 outstanding');
  r = await call('admin.js', { token: 'tAdm', query: { view: 'bookings', q: 'arjun' } });
  assert.strictEqual(r.body.bookings.length, 1); assert.strictEqual(r.body.bookings[0].profiles.name, 'Arjun Sharma'); ok('admin search by customer name works');
  r = await call('admin.js', { token: 'tAdm', query: { view: 'events' } });
  assert.strictEqual(r.body.events[0].members, 1); assert.strictEqual(r.body.events[0].videos.length, 2); ok('admin event view: 1 member, 2 videos, code listed');

  r = await call('contact.js', { method: 'POST', body: { topic: 'General question', name: 'Neha', email: 'neha@example.com', message: 'Hello' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(mails('Website message — General question').length, 1); ok('contact form saved and emailed (no login needed)');

  r = await call('bookings.js', { token: 'tA' });
  assert.strictEqual(r.body.bookings.length, 1); assert.ok(!('internal_note' in r.body.bookings[0]) || r.body.bookings[0].internal_note === undefined); ok('customer booking list hides internal admin notes');


  assert.equal((await call('admin.js',{token:'tA',query:{view:'messages'}})).status,403);
  assert.equal((await call('admin.js',{token:'tAdm',query:{view:'messages'}})).body.messages.length,1);
  assert.equal((await call('redeem.js',{method:'POST',token:'tB',body:{code}})).status,200);
  assert.equal((await P.query('select uses from access_codes where code=$1',[code])).rows[0].uses,1);
  ok('private messages and repeat redemption');
  const googleId=crypto.randomUUID();
  await P.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,'new@example.org',$2)",[googleId,JSON.stringify({full_name:'New Player',is_admin:true})]);
  tokens.tGoogle={id:googleId,email:'new@example.org',user_metadata:{full_name:'New Player'}};
  for(let i=0;i<2;i++){
    const p=(await call('me.js',{token:'tGoogle'})).body.profile;
    assert.equal(p.name,'New Player');assert.equal(p.is_admin,false);assert.equal(p.phone,null);
  }
  await P.query("delete from profiles where id=$1",[googleId]);
  await Promise.all([1,2].map(async()=>assert.equal((await call('me.js',{token:'tGoogle'})).status,200)));
  ok('new Google identity, returning user, concurrent recovery');
  const booking=(await P.query("select id,user_id from bookings where ref=$1",[ref2])).rows[0];
  const settle=()=>P.query("insert into payments(user_id,booking_id,purpose,amount,status,razorpay_payment_id) values($1,$2,'balance',13000,'paid',$3)",[booking.user_id,booking.id,crypto.randomUUID()]);
  const attempts=await Promise.allSettled([settle(),settle()]);
  assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
  assert.equal((await P.query("select amount_paid from bookings where id=$1",[booking.id])).rows[0].amount_paid,18000);
  ok('competing receipts cannot overpay');
  console.log('\nAll ' + step + ' checks passed. Stub emails: ' + sent.length);
  await P.close();
})().catch(async (e) => { console.error('\nFAILED at step ' + (step + 1) + ':', e); process.exit(1); });


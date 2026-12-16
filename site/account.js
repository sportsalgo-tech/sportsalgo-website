/*
 * SportsAlgo accounts — runs on every page.
 *   window.SA.login()        phone + one-time code (Supabase Auth); creates the account on first login
 *   window.SA.book(payload)  verify phone if needed, save the booking, email SportsAlgo + customer
 *   window.SA.api(path)      call /api/* with the login attached
 *   window.SA.pay(opts)      Razorpay Checkout for a booking payment or a paid video
 *
 * Switched on by SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY in site-config.js. Until then SA.enabled is false and the
 * booking and contact forms keep working the old way (Google Sheet + WhatsApp).
 * DEMO mode (SA_CONFIG.DEMO = true, or ?demo=1 in the address) fakes the server with sample data so the
 * pages can be reviewed before any accounts are set up. Any 6 digits work as the code.
 */
(function () {
  'use strict';
  var C = window.SA_CONFIG || {};
  var q = location.search || '';
  var DEMO = !!C.DEMO || /[?&]demo=1\b/.test(q) || (function () { try { return localStorage.getItem('sa-demo-on') === '1'; } catch (e) { return false; } })();
  if (/[?&]demo=1\b/.test(q)) { try { localStorage.setItem('sa-demo-on', '1'); } catch (e) {} }
  if (/[?&]demo=0\b/.test(q)) { try { localStorage.removeItem('sa-demo-on'); localStorage.removeItem('sa-demo'); } catch (e) {} DEMO = !!C.DEMO; }
  var SB_KEY = C.SUPABASE_PUBLISHABLE_KEY || C.SUPABASE_ANON_KEY || '';
  var LIVE = !!(C.SUPABASE_URL && SB_KEY && window.supabase && window.supabase.createClient);
  var sb = LIVE && !DEMO ? window.supabase.createClient(C.SUPABASE_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sa-auth' } }) : null;

  // ───────────────────────── helpers
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '')); }
  function inr(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function niceDate(s) {
    if (!s) return '';
    var d = new Date(String(s).length <= 10 ? s + 'T00:00:00' : s);
    return isNaN(d) ? String(s) : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  function normPhone(p) {
    var d = String(p || '').replace(/[^0-9]/g, '');
    if (d.length === 10) return '+91' + d;
    if (d.length === 12 && d.indexOf('91') === 0) return '+' + d;
    if (d.length === 11 && d[0] === '0') return '+91' + d.slice(1);
    return d ? '+' + d : '';
  }
  function prettyPhone(p) { var d = normPhone(p).replace('+91', ''); return d.length === 10 ? '+91 ' + d.slice(0, 5) + ' ' + d.slice(5) : p; }
  function err(code, message) { var e = new Error(message || code); e.code = code; return e; }
  var STATUS = {
    requested: ['Request received', 'We are checking availability'],
    awaiting_advance: ['Confirmed · advance due', 'Pay the advance to lock in the slot'],
    booked: ['Booked', 'Advance paid. See you at the ground'],
    awaiting_balance: ['Balance due', 'Pay the balance to unlock your video'],
    completed: ['Paid in full', 'Your video unlocks as soon as it is ready'],
    cancelled: ['Cancelled', '']
  };

  // ───────────────────────── styles for the login / payment dialog
  function css() {
    if (document.getElementById('sa-acc-css')) return;
    var s = document.createElement('style'); s.id = 'sa-acc-css';
    s.textContent = [
      '.sa-ov{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif}',
      '.sa-dlg{position:relative;width:100%;max-width:420px;box-sizing:border-box;padding:30px 26px 24px;border-radius:22px;border:1px solid rgba(var(--ink),.12);background-color:var(--bg);color:var(--fg);box-shadow:0 24px 64px rgba(0,0,0,.45)}',
      '.sa-dlg h2{margin:0 0 6px;font-family:"Barlow Condensed",sans-serif;font-weight:800;font-size:34px;line-height:1;text-transform:uppercase}',
      '.sa-dlg h2 span{color:#C41E1E}',
      '.sa-dlg p{margin:0 0 18px;font-size:14px;line-height:1.6;color:var(--muted)}',
      '.sa-dlg .sa-mtabs{display:flex;gap:4px;padding:4px;margin:0 44px 18px 0;border:1px solid rgba(var(--ink),.12);border-radius:999px}',
      '.sa-dlg .sa-mtab{flex:1;min-height:40px;border:0;border-radius:999px;background:none;color:var(--muted);font-family:"JetBrains Mono",monospace;font-size:11px;letter-spacing:.12em;cursor:pointer}',
      '.sa-dlg .sa-mtab[aria-pressed="true"]{background-color:#C41E1E;color:#fff}',
      '.sa-dlg [hidden]{display:none!important}',
      '.sa-dlg .sa-phl{margin-top:12px}',
      '.sa-dlg .sa-reg + .sa-phl{margin-top:12px}',
      '.sa-dlg{max-height:calc(100vh - 32px);overflow-y:auto}',
      '.sa-dlg .sa-ey{font-family:"JetBrains Mono",monospace;font-size:10px;letter-spacing:.2em;color:var(--subtle);margin-bottom:10px}',
      '.sa-dlg label{display:block;font-size:13px;color:var(--muted);margin-bottom:8px}',
      '.sa-dlg .sa-row{display:flex;border:1px solid rgba(var(--ink),.14);border-radius:14px;overflow:hidden;background-color:var(--field)}',
      '.sa-dlg .sa-row span{display:flex;align-items:center;padding:0 14px;border-right:1px solid rgba(var(--ink),.1);color:var(--muted);font-size:16px}',
      '.sa-dlg input{flex:1;min-width:0;height:52px;padding:0 14px;border:0;outline:0;background:transparent;color:var(--fg);font-size:16px;font-family:Inter,sans-serif}',
      '.sa-dlg input.sa-code{letter-spacing:.5em;font-family:"JetBrains Mono",monospace;font-size:22px;text-align:center}',
      '.sa-dlg .sa-row:focus-within{border-color:#C41E1E}',
      '.sa-dlg .sa-go{width:100%;margin-top:16px;min-height:52px;border:0;border-radius:999px;background-color:#C41E1E;color:#fff;font-family:"JetBrains Mono",monospace;font-size:12px;letter-spacing:.14em;cursor:pointer}',
      '.sa-dlg .sa-go:hover{background-color:#A81919}',
      '.sa-dlg .sa-go[disabled]{opacity:.6;cursor:default}',
      '.sa-dlg .sa-link{background:none;border:0;padding:0;color:var(--muted);font-size:13px;text-decoration:underline;cursor:pointer;font-family:Inter,sans-serif}',
      '.sa-dlg .sa-foot{display:flex;justify-content:space-between;gap:12px;margin-top:14px;font-size:13px;color:var(--subtle)}',
      '.sa-dlg .sa-err{margin-top:12px;font-size:13px;color:#E5484D;min-height:1px}',
      '.sa-dlg .sa-x{position:absolute;top:14px;right:14px;width:40px;height:40px;border-radius:999px;border:1px solid rgba(var(--ink),.12);background:none;color:var(--fg);cursor:pointer;font-size:18px;line-height:1}',
      '.sa-dlg .sa-demo{margin-top:14px;padding:10px 12px;border-radius:12px;background-color:rgba(196,30,30,.1);font-size:12px;color:var(--muted)}',
      '.sa-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:210;max-width:calc(100vw - 32px);padding:14px 20px;border-radius:14px;background-color:#111;color:#fff;font:14px/1.4 Inter,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.35)}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function toast(msg) {
    css();
    var t = document.createElement('div'); t.className = 'sa-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3600);
  }
  function dialog(html) {
    css();
    var ov = document.createElement('div'); ov.className = 'sa-ov';
    ov.innerHTML = '<div class="sa-dlg" role="dialog" aria-modal="true">' + '<button class="sa-x" type="button" aria-label="Close">×</button>' + html + '</div>';
    document.body.appendChild(ov);
    document.documentElement.style.overflow = 'hidden';
    return {
      el: ov.firstChild,
      close: function () { ov.remove(); document.documentElement.style.overflow = ''; },
      onClose: function (fn) {
        var self = this;
        ov.querySelector('.sa-x').addEventListener('click', function () { self.close(); fn(); });
        ov.addEventListener('click', function (e) { if (e.target === ov) { self.close(); fn(); } });
      }
    };
  }

  // ───────────────────────── demo back end (sample data, saved in this browser only)
  var DemoStore = {
    load: function () {
      try { var s = JSON.parse(localStorage.getItem('sa-demo') || 'null'); if (s && s.v === 5) return s; } catch (e) {}
      var today = new Date(); var day = function (n) { var d = new Date(today.getTime() + n * 86400000); return d.toISOString().slice(0, 10); };
      var s2 = {
        v: 5, session: null,
        profile: { id: 'demo', name: 'Demo Player', phone: '+919876543210', email: 'demo@sportsalgo.in', team: 'Rohini Rangers FC', whatsapp_ok: true, is_admin: true },
        bookings: [
          { ref: 'SA-' + day(-9).slice(8, 10) + day(-9).slice(5, 7) + '-4821', kind: 'team', status: 'completed', service: 'Coverage + Highlights', sport: 'Football', match_date: day(-9), kickoff: '18:30', hours: 2, ground: 'Claygrounds, Faridabad', estimated_total: 3200, total_amount: 3200, advance_amount: 1600, amount_paid: 3200, details: { rate: 'Peak' }, created_at: day(-12) + 'T10:00:00Z', profile: 'Demo Player' },
          { ref: 'SA-' + day(-2).slice(8, 10) + day(-2).slice(5, 7) + '-5530', kind: 'team', status: 'awaiting_balance', service: 'Match Coverage', sport: 'Badminton', match_date: day(-2), kickoff: '16:00', hours: 1.5, ground: 'The Den, Ghitorni', estimated_total: 1350, total_amount: 1350, advance_amount: 675, amount_paid: 675, details: { rate: 'Off-peak' }, created_at: day(-5) + 'T09:00:00Z', profile: 'Demo Player' },
          { ref: 'SA-' + day(4).slice(8, 10) + day(4).slice(5, 7) + '-7781', kind: 'team', status: 'awaiting_advance', service: 'Coverage + Highlights', sport: 'Football', match_date: day(4), kickoff: '19:00', hours: 1, ground: 'Adidas Base, Chhatarpur', estimated_total: 1600, total_amount: 1600, advance_amount: 800, amount_paid: 0, admin_note: 'Please arrive 15 minutes early so we can set up.', details: { rate: 'Peak' }, created_at: day(-1) + 'T12:00:00Z', profile: 'Demo Player' }
        ],
        payments: [], events: [{ id: 'ev1', name: 'GPL Winter League', organiser: 'Gurugram Pro League', venue: 'Gallant Play Arena', event_date: day(-6), codes: [{ code: 'GPL-26-DEMO', uses: 3, max_uses: null, active: true }], members: 3 }],
        joined: [], bought: [],
        videos: [
          { id: 'v1', title: 'Rohini Rangers vs Dwarka United', booking: 0, recorded_on: day(-9), duration_label: '1:52:10' },
          { id: 'v2', title: 'Badminton singles · court 2', booking: 1, recorded_on: day(-2), duration_label: '1:24:05' },
          { id: 'v3', title: 'GPL Winter League · Group stage highlights', event: 'ev1', recorded_on: day(-6), duration_label: '8:40' },
          { id: 'v4', title: 'GPL Winter League · Final: Lions vs Tigers', event: 'ev1', price: 199, recorded_on: day(-6), duration_label: '1:48:30' }
        ],
        messages: [{ topic: 'Tournament or league quote', name: 'Neha Kapoor', email: 'neha@example.com', phone: '+91 99999 11111', body: 'We are running a 16-team 7-a-side tournament in January. Can you cover all matches?', created_at: day(-1) + 'T08:00:00Z' }]
      };
      // Requests from other customers: only the admin portal sees these.
      var ago = function (min) { return new Date(Date.now() - min * 60000).toISOString(); };
      var rf = function (n, k) { var d = day(n); return 'SA-' + d.slice(8, 10) + d.slice(5, 7) + '-' + k; };
      s2.others = [
        { ref: rf(0, '6612'), kind: 'team', status: 'requested', service: 'Coverage + Highlights', sport: 'Football', match_date: day(3), kickoff: '20:00', hours: 2, ground: 'Gallant Play Arena, Gurugram', estimated_total: 3200, amount_paid: 0, details: { rate: 'Peak', notes: 'League match, 7-a-side. Pitch 3.' }, created_at: ago(25), cust: { name: 'Rohan Mehta', phone: '+919810045521', email: 'rohan.mehta@example.com', team: 'Gurugram Strikers' } },
        { ref: rf(0, '9310'), kind: 'event', status: 'requested', service: 'Coverage + Highlights', sport: 'Football, Badminton', match_date: day(33), hours: 12, ground: 'DPS Rohini, Sector 24', amount_paid: 0, details: { orgType: 'School', orgName: 'Delhi Public School, Rohini', role: 'Sports coordinator', event: 'Annual Sports Meet', dates: [{ date: day(33), hours: 6 }, { date: day(34), hours: 6 }], notes: 'Two pitches running at once.' }, created_at: ago(140), cust: { name: 'Ritu Malhotra', phone: '+919811177001', email: 'sports@dpsrohini.example', team: '' } },
        { ref: rf(-1, '7044'), kind: 'team', status: 'requested', service: 'Match Coverage', sport: 'Pickleball (−25%)', match_date: day(2), kickoff: '11:00', hours: 1, ground: 'Smash Pickleball, Saket', estimated_total: 900, amount_paid: 0, details: { rate: 'Off-peak' }, created_at: ago(60 * 20), cust: { name: 'Kabir Anand', phone: '+919899012345', email: 'kabir@example.com', team: '' } },
        { ref: rf(-3, '3390'), kind: 'team', status: 'booked', service: 'Coverage + Highlights', sport: 'Cricket', match_date: day(1), kickoff: '18:00', hours: 2, ground: 'Turf Park, Dwarka', estimated_total: 3200, total_amount: 3200, advance_amount: 1600, amount_paid: 1600, details: { rate: 'Peak' }, created_at: ago(60 * 72), cust: { name: 'Aman Gill', phone: '+919876500011', email: 'aman.gill@example.com', team: 'Dwarka Royals' } },
        { ref: rf(-11, '2801'), kind: 'team', status: 'completed', service: 'Match Coverage', sport: 'Football', match_date: day(-6), kickoff: '19:30', hours: 1, ground: 'Claygrounds, Faridabad', estimated_total: 1600, total_amount: 1600, advance_amount: 800, amount_paid: 1600, details: { rate: 'Peak' }, created_at: ago(60 * 24 * 11), cust: { name: 'Nikhil Rao', phone: '+919811223344', email: 'nikhil@example.com', team: 'Faridabad FC' } }
      ];
      s2.payments = [
        { ref: s2.others[3].ref, purpose: 'advance', amount: 1600, status: 'paid', razorpay_payment_id: 'pay_PbX81kQz2Lm9aa', paid_at: ago(60 * 70), who: 'Aman Gill' },
        { ref: s2.others[4].ref, purpose: 'balance', amount: 800, status: 'paid', razorpay_payment_id: 'manual-upi-1796', paid_at: ago(60 * 24 * 5), who: 'Nikhil Rao' },
        { ref: s2.others[4].ref, purpose: 'advance', amount: 800, status: 'paid', razorpay_payment_id: 'pay_PaQ19ccYt0uv3k', paid_at: ago(60 * 24 * 10), who: 'Nikhil Rao' },
        { ref: s2.bookings[1].ref, purpose: 'advance', amount: 675, status: 'paid', razorpay_payment_id: 'pay_PaZ02nnEw8rt1x', paid_at: ago(60 * 24 * 4), who: 'Demo Player' },
        { ref: s2.bookings[0].ref, purpose: 'balance', amount: 1600, status: 'paid', razorpay_payment_id: 'pay_PZk55aaRr2qe0p', paid_at: ago(60 * 24 * 8), who: 'Demo Player' },
        { ref: s2.bookings[0].ref, purpose: 'advance', amount: 1600, status: 'paid', razorpay_payment_id: 'pay_PZb77bbQq1wd9o', paid_at: ago(60 * 24 * 11), who: 'Demo Player' }
      ];
      // videos point at bookings by reference
      s2.videos.forEach(function (v) { if (v.booking !== undefined) { v.bookingRef = s2.bookings[v.booking].ref; delete v.booking; } });
      return s2;
    },
    save: function (s) { try { localStorage.setItem('sa-demo', JSON.stringify(s)); } catch (e) {} }
  };
  var DEMO_VIDEO = '_blob/45f2a04ef4112f8cbf512ff4c3d7fa3f.mp4', DEMO_POSTER = '_blob/e68b2956826a8488fa4ee9d11aef07eb.jpg';
  function payableOf(b) {
    var total = b.total_amount || 0, paid = b.amount_paid || 0, rest = Math.max(0, total - paid);
    if (b.status === 'awaiting_advance') { var adv = Math.max(0, (b.advance_amount || 0) - paid); return adv > 0 ? { advance: adv, full: rest } : { full: rest }; }
    if ((b.status === 'booked' || b.status === 'awaiting_balance') && rest > 0) return { balance: rest };
    return {};
  }
  function demoCard(s, v) {
    var acc;
    if (v.bookingRef) {
      var b = s.bookings.filter(function (x) { return x.ref === v.bookingRef; })[0];
      if (!b) return null;
      acc = b.status === 'completed' ? { access: 'full' } : { access: 'locked', reason: 'balance_due', ref: b.ref, due: (b.total_amount || 0) - (b.amount_paid || 0) };
      acc.group = 'Your match'; acc.group_sub = b.ref;
    } else {
      if (s.joined.indexOf(v.event) === -1) return null;
      var ev = s.events.filter(function (e) { return e.id === v.event; })[0] || {};
      acc = !v.price || s.bought.indexOf(v.id) !== -1 ? { access: 'full' } : { access: 'locked', reason: 'purchase', price: v.price };
      acc.group = ev.name; acc.group_sub = ev.organiser;
    }
    return { id: v.id, title: v.title, recorded_on: v.recorded_on, duration_label: v.duration_label, price: v.price || 0, has_teaser: true, teaser_thumb: DEMO_POSTER,
      access: acc.access, reason: acc.reason || null, due: acc.due || null, ref: acc.ref || null, group: acc.group, group_sub: acc.group_sub };
  }
  function demoApi(path, opts) {
    var s = DemoStore.load(); var method = (opts && opts.method) || 'GET'; var body = (opts && opts.body) || {};
    var u = new URL(path, location.href); var p = u.pathname.replace(/^.*\/api\//, ''); var Q = function (k) { return u.searchParams.get(k); };
    var needLogin = ['contact'].indexOf(p) === -1;
    if (needLogin && !s.session) return Promise.reject(err('login_required', 'Please log in with your phone number.'));
    var done = function (x) { DemoStore.save(s); return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(x))); }, 260); }); };
    var byRef = function (ref) { var b = s.bookings.filter(function (x) { return x.ref === ref; })[0]; if (!b) throw err('not_found', 'Booking ' + ref + ' not found.'); return b; };
    try {
      if (p === 'me') { if (method === 'POST') Object.assign(s.profile, body); return done({ profile: s.profile }); }
      if (p === 'bookings' && method === 'POST') {
        var d = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var ref = 'SA-' + pad(d.getDate()) + pad(d.getMonth() + 1) + '-' + Math.floor(1000 + Math.random() * 9000);
        var nb = body.kind === 'event'
          ? { ref: ref, kind: 'event', status: 'requested', service: body.service, sport: body.sports, match_date: (body.dates || []).map(function (r) { return r.date; }).filter(Boolean).sort()[0], hours: (body.dates || []).reduce(function (a, r) { return a + Number(r.hours || 0); }, 0), ground: body.venue, details: { orgType: body.orgType, orgName: body.orgName, event: body.event, dates: body.dates, notes: body.notes }, amount_paid: 0, created_at: d.toISOString(), profile: body.name }
          : { ref: ref, kind: 'team', status: 'requested', service: body.service, sport: body.sport, match_date: body.date, kickoff: body.kickoff, hours: body.hours, ground: body.ground, estimated_total: body.estimatedTotal, amount_paid: 0, details: { rate: body.rate, notes: body.notes }, created_at: d.toISOString(), profile: body.name };
        s.bookings.unshift(nb); Object.assign(s.profile, { name: body.name || s.profile.name, email: body.email || s.profile.email });
        return done({ ref: ref, booking: nb });
      }
      if (p === 'bookings') {
        if (Q('ref')) {
          var b = byRef(Q('ref'));
          var vids = s.videos.filter(function (v) { return v.bookingRef === b.ref; }).map(function (v) { return demoCard(s, v); });
          return done({ booking: Object.assign({}, b, { payable: payableOf(b) }), payments: s.payments.filter(function (x) { return x.ref === b.ref; }), videos: vids });
        }
        return done({ bookings: s.bookings.map(function (b) { return Object.assign({}, b, { payable: payableOf(b) }); }) });
      }
      if (p === 'videos') {
        if (Q('id')) {
          var v = s.videos.filter(function (x) { return x.id === Q('id'); })[0]; var c = v && demoCard(s, v);
          if (!c) throw err('no_access', 'This video is not on your account. If you have an access code, enter it in My account.');
          c.context = v.event ? { type: 'event', name: c.group, organiser: c.group_sub } : { type: 'booking', ref: c.group_sub };
          c.file = DEMO_VIDEO; c.poster = DEMO_POSTER; c.embed = null; c.teaser_embed = null; c.demo = true;
          return done({ video: c });
        }
        return done({ videos: s.videos.map(function (v) { return demoCard(s, v); }).filter(Boolean), events: s.joined.length });
      }
      if (p === 'redeem') {
        var code = String(body.code || '').trim().toUpperCase();
        var ev = s.events.filter(function (e) { return e.codes.some(function (c) { return c.code === code && c.active; }); })[0];
        if (!ev) throw err('invalid_code', 'That code is not valid. Check it with the organiser. (Demo code: GPL-26-DEMO)');
        if (s.joined.indexOf(ev.id) === -1) { s.joined.push(ev.id); ev.members++; }
        return done({ event: { id: ev.id, name: ev.name, organiser: ev.organiser }, videos: s.videos.filter(function (x) { return x.event === ev.id; }).length });
      }
      if (p === 'contact') { s.messages.unshift({ topic: body.topic, name: body.name, email: body.email, phone: body.phone, body: body.message, created_at: new Date().toISOString() }); return done({ ok: true }); }
      if (p === 'admin') return demoAdmin(s, method, body, Q, byRef, done);
    } catch (e) { return Promise.reject(e); }
    return Promise.reject(err('not_found', 'Unknown demo call ' + p));
  }
  function demoApplyPayment(s, b, amount, purpose) {
    if (b.status === 'booked' && b.amount_paid + amount >= b.total_amount) { /* paid early; stays booked until played */ }
    b.amount_paid = (b.amount_paid || 0) + amount;
    if (b.status === 'awaiting_advance' && b.amount_paid >= b.advance_amount) b.status = 'booked';
    if (b.status === 'awaiting_balance' && b.amount_paid >= b.total_amount) b.status = 'completed';
    s.payments.unshift({ ref: b.ref, purpose: purpose, amount: amount, status: 'paid', razorpay_payment_id: 'pay_demo' + Date.now().toString(36), paid_at: new Date().toISOString(), who: (b.cust && b.cust.name) || b.profile || s.profile.name });
  }
  function demoAdmin(s, method, a, Q, byRef, done) {
    var all = function () { return s.bookings.concat(s.others || []).sort(function (x, y) { return String(y.created_at).localeCompare(String(x.created_at)); }); };
    var adminByRef = function (ref) { var b = all().filter(function (x) { return x.ref === ref; })[0]; if (!b) throw err('not_found', 'Booking ' + ref + ' not found.'); return b; };
    var custOf = function (b) { return b.cust || { name: b.profile || s.profile.name, phone: s.profile.phone, email: s.profile.email, team: s.profile.team }; };
    if (method === 'GET') {
      var view = Q('view') || 'overview';
      var withP = function (b) { return Object.assign({}, b, { profiles: custOf(b) }); };
      if (view === 'overview') {
        var counts = {}, paid = 0, out = 0;
        all().forEach(function (b) { counts[b.status] = (counts[b.status] || 0) + 1; paid += b.amount_paid || 0; if (b.status !== 'cancelled' && b.total_amount) out += Math.max(0, b.total_amount - (b.amount_paid || 0)); });
        return done({ counts: counts, paid: paid, outstanding: out, latest: all().slice(0, 8).map(withP) });
      }
      if (view === 'bookings') {
        var term = (Q('q') || '').toLowerCase(), st = Q('status') || '';
        return done({ bookings: all().filter(function (b) { return (!st || b.status === st) && (!term || JSON.stringify(b).toLowerCase().indexOf(term) !== -1); }).map(withP) });
      }
      if (view === 'booking') {
        var b = adminByRef(Q('ref'));
        return done({ booking: b, profile: Object.assign({ whatsapp_ok: true }, custOf(b)), payments: s.payments.filter(function (x) { return x.ref === b.ref; }), videos: s.videos.filter(function (v) { return v.bookingRef === b.ref; }).map(function (v) { return Object.assign({ provider: 'youtube', full_ref: 'demo', published: true }, v); }), payable: payableOf(b) });
      }
      if (view === 'events') return done({ events: s.events.map(function (e) { return Object.assign({}, e, { videos: s.videos.filter(function (v) { return v.event === e.id; }).map(function (v) { return Object.assign({ provider: v.price ? 'bunny' : 'youtube', full_ref: 'demo', published: true }, v); }) }); }) });
      if (view === 'payments') return done({ payments: s.payments.map(function (x) { return Object.assign({}, x, { profiles: { name: x.who || s.profile.name, phone: '' }, bookings: x.ref ? { ref: x.ref } : null, videos: x.title ? { title: x.title } : null }); }) });
      if (view === 'messages') return done({ messages: s.messages });
    }
    var b2 = a.ref ? adminByRef(a.ref) : null;
    switch (a.action) {
      case 'confirm': b2.total_amount = Number(a.total); b2.advance_amount = a.advance ? Number(a.advance) : Math.round(b2.total_amount / 2); b2.status = 'awaiting_advance'; b2.admin_note = a.note || null; return done({ booking: b2 });
      case 'remind': return done({ booking: b2 });
      case 'mark_played': b2.status = b2.amount_paid >= b2.total_amount ? 'completed' : 'awaiting_balance'; return done({ booking: b2 });
      case 'cancel': b2.status = 'cancelled'; return done({ booking: b2 });
      case 'record_payment': demoApplyPayment(s, b2, Number(a.amount), b2.status === 'awaiting_advance' ? 'advance' : 'balance'); return done({ booking: b2 });
      case 'note': b2.internal_note = a.internal_note; return done({ booking: b2 });
      case 'add_video':
        var v = { id: 'v' + Date.now(), title: a.title, recorded_on: a.recorded_on || (b2 && b2.match_date), duration_label: a.duration_label, price: a.price ? Number(a.price) : 0 };
        if (b2) v.bookingRef = b2.ref; else v.event = a.eventId;
        s.videos.push(v); return done({ video: v });
      case 'create_event': var e = { id: 'ev' + Date.now(), name: a.name, organiser: a.organiser, venue: a.venue, event_date: a.event_date, codes: [], members: 0 }; s.events.unshift(e); return done({ event: e });
      case 'create_code':
        var ev = s.events.filter(function (x) { return x.id === a.eventId; })[0];
        var c = { code: (a.code || ((ev.name.match(/\b\w/g) || ['S']).join('').slice(0, 4).toUpperCase() + '-' + String(new Date().getFullYear()).slice(2) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase())), uses: 0, max_uses: a.max_uses || null, active: true };
        ev.codes.unshift(c); return done({ code: c });
      case 'toggle_code': s.events.forEach(function (x) { x.codes.forEach(function (c) { if (c.code === a.code) c.active = !!a.active; }); }); return done({});
    }
    return Promise.reject(err('unknown_action'));
  }

  // ───────────────────────── centralized auth routing & open-redirect guard
  var AUTH_ROUTE_MAP = {
    '/': '/',
    '/home': '/',
    '/index.html': '/',
    '/main.dc.html': '/',
    '/services': '/services',
    '/services.dc.html': '/services',
    '/process': '/process',
    '/process.dc.html': '/process',
    '/about': '/about',
    '/about.dc.html': '/about',
    '/faq': '/faq',
    '/faq.dc.html': '/faq',
    '/contact': '/contact',
    '/contact.dc.html': '/contact',
    '/connect': '/connect',
    '/connect.dc.html': '/connect',
    '/book': '/book',
    '/book.dc.html': '/book',
    '/account': '/account',
    '/account.dc.html': '/account',
    '/watch': '/watch',
    '/watch.dc.html': '/watch'
  };
  var PROTECTED_ROUTES = { '/book': true, '/account': true, '/watch': true };

  function normalizePathname(rawPath) {
    var p = String(rawPath || '').trim().toLowerCase().replace(/\/+$/, '');
    return p || '/';
  }

  function sanitizeRedirect(raw, fallback) {
    var fb = typeof fallback === 'string' ? fallback : '/account';
    if (!raw || typeof raw !== 'string') return fb;
    var s = raw.trim();
    if (!s || /[\x00-\x1f\x7f\\]/.test(s)) return fb;
    if (s.indexOf('//') === 0 || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) return fb;
    if (s.charAt(0) !== '/') {
      if (s.indexOf('./') === 0) s = s.slice(2);
      s = '/' + s;
    }
    if (s.indexOf('//') === 0) return fb;
    try {
      var parsed = new URL(s, 'https://sportsalgo.local');
      if (parsed.origin !== 'https://sportsalgo.local' || parsed.username || parsed.password) return fb;
      var mapped = AUTH_ROUTE_MAP[normalizePathname(parsed.pathname)];
      if (!mapped) return fb;
      return mapped + (parsed.search || '') + (parsed.hash || '');
    } catch (e) {
      return fb;
    }
  }

  function isProtectedRoute(pathname) {
    var p = normalizePathname(pathname == null ? location.pathname : pathname);
    return !!PROTECTED_ROUTES[AUTH_ROUTE_MAP[p] || p];
  }

  function getCurrentReturnPath() {
    var cur = (location.pathname || '/') + (location.search || '') + (location.hash || '');
    return sanitizeRedirect(cur, '/account');
  }

  function buildLoginUrl(target) {
    var safeTarget = sanitizeRedirect(target || getCurrentReturnPath(), '');
    return safeTarget ? '/login?redirect=' + encodeURIComponent(safeTarget) : '/login';
  }

  function getPostLoginTarget() {
    var params;
    try { params = new URLSearchParams(location.search || ''); } catch (e) { params = null; }
    var raw = params ? params.get('redirect') : null;
    return sanitizeRedirect(raw, '/account');
  }

  // ───────────────────────── session + API
  function demoState() { return DemoStore.load(); }
  function getSession() {
    if (DEMO) { var s = demoState(); return Promise.resolve(s.session); }
    if (!sb) return Promise.resolve(null);
    return sb.auth.getSession().then(function (r) {
      var session = (r && r.data && r.data.session) || null;
      if (!session) return null;
      if (session.expires_at && session.expires_at * 1000 <= Date.now() + 5000) {
        return sb.auth.refreshSession().then(function (rr) {
          var next = (rr && rr.data && rr.data.session) || null;
          if (!next) { _profile = null; try { sb.auth.signOut(); } catch (e) {} return null; }
          return next;
        }, function () {
          _profile = null;
          try { sb.auth.signOut(); } catch (e) {}
          return null;
        });
      }
      return session;
    }, function () { return null; });
  }
  function api(path, opts) {
    opts = opts || {};
    if (DEMO) return demoApi(path, opts);
    if (!sb) return Promise.reject(err('not_configured', 'Accounts are not switched on yet.'));
    return getSession().then(function (session) {
      var headers = { 'Content-Type': 'application/json' };
      if (session) headers.Authorization = 'Bearer ' + session.access_token;
      return fetch(path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          if (r.status === 401 || j.error === 'login_required') {
            _profile = null;
            if (isProtectedRoute(location.pathname)) {
              location.replace(buildLoginUrl(getCurrentReturnPath()));
            }
          }
          throw err(j.error || 'http_' + r.status, j.message || 'Something went wrong. Please try again.');
        }
        return j;
      });
    });
  }
  var _profile = null;
  function profile(force) {
    if (_profile && !force) return Promise.resolve(_profile);
    return getSession().then(function (s) {
      if (!s) { _profile = null; return null; }
      return api('/api/me').then(function (j) { _profile = j.profile; return _profile; }, function () { _profile = null; return null; });
    });
  }
  function logout(opts) {
    _profile = null;
    var p = DEMO
      ? (function () { var s = demoState(); s.session = null; DemoStore.save(s); return Promise.resolve(); })()
      : (sb ? sb.auth.signOut() : Promise.resolve());
    return p.then(function () {
      if (opts && opts.redirect) {
        location.replace(opts.redirect === '/login' ? '/login' : sanitizeRedirect(opts.redirect, '/'));
      }
    });
  }
  function requireAuth(opts) {
    opts = opts || {};
    var returnTo = opts.redirect || getCurrentReturnPath();
    return getSession().then(function (s) {
      if (!s) {
        if (opts.redirectOnUnauth !== false) location.replace(buildLoginUrl(returnTo));
        return null;
      }
      return profile().then(function (p) {
        if (!p) {
          return logout().then(function () {
            if (opts.redirectOnUnauth !== false) location.replace(buildLoginUrl(returnTo));
            return null;
          });
        }
        return { session: s, profile: p };
      });
    });
  }

  if (sb && !DEMO && sb.auth && sb.auth.onAuthStateChange) {
    sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_OUT' || !session) {
        _profile = null;
        if (isProtectedRoute(location.pathname)) {
          location.replace(buildLoginUrl(getCurrentReturnPath()));
        }
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        _profile = null;
      }
    });
  }

  // ───────────────────────── account dialog: "Create an account" or "Log in", then the 6-digit code
  // opts.mode: 'register' | 'login'. Resolves with the profile (name, email, phone) once verified.
  function login(opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var mode = opts.mode === 'register' ? 'register' : 'login';
      var phone = normPhone(opts.phone || '');
      var tabBtn = function (m, t) { return '<button type="button" class="sa-mtab" data-m="' + m + '">' + t + '</button>'; };
      var d = dialog(
        '<div class="sa-mtabs" role="group" aria-label="Account">' + tabBtn('register', 'CREATE ACCOUNT') + tabBtn('login', 'LOG IN') + '</div>' +
        '<h2 class="sa-title"></h2>' +
        '<p class="sa-intro"></p>' +
        '<form class="sa-step1" novalidate>' +
          '<div class="sa-reg"><label for="sa-nm">Your name</label><div class="sa-row"><input id="sa-nm" type="text" autocomplete="name" maxlength="80" placeholder="Full name"></div>' +
          '<label for="sa-em" style="margin-top:12px">Email (for receipts and payment links)</label><div class="sa-row"><input id="sa-em" type="email" autocomplete="email" maxlength="120" placeholder="you@club.com"></div></div>' +
          '<label for="sa-ph" class="sa-phl">Mobile number</label><div class="sa-row"><span>+91</span><input id="sa-ph" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="98765 43210"></div>' +
          '<button class="sa-go" type="submit">SEND CODE →</button></form>' +
        '<form class="sa-step2" hidden><label for="sa-code">Enter the 6-digit code</label><div class="sa-row"><input id="sa-code" class="sa-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div>' +
          '<button class="sa-go" type="submit">VERIFY →</button><div class="sa-foot"><button type="button" class="sa-link sa-change">Change number</button><button type="button" class="sa-link sa-resend" disabled>Resend code</button></div></form>' +
        '<form class="sa-step3" hidden novalidate><label for="sa-nm3">Your name</label><div class="sa-row"><input id="sa-nm3" type="text" autocomplete="name" maxlength="80" placeholder="Full name"></div>' +
          '<label for="sa-em3" style="margin-top:12px">Email (for receipts and payment links)</label><div class="sa-row"><input id="sa-em3" type="email" autocomplete="email" maxlength="120" placeholder="you@club.com"></div>' +
          '<button class="sa-go" type="submit">SAVE AND CONTINUE →</button></form>' +
        '<div class="sa-err" role="alert"></div>' +
        (DEMO ? '<div class="sa-demo">Demo mode: no text is sent. Use any 6 digits.</div>' : '')
      );
      var el = d.el, $ = function (sel) { return el.querySelector(sel); };
      var f1 = $('.sa-step1'), f2 = $('.sa-step2'), f3 = $('.sa-step3'), errEl = $('.sa-err'), ph = $('#sa-ph'), code = $('#sa-code');
      var resend = $('.sa-resend'), timer = null, settled = false;
      d.onClose(function () { clearInterval(timer); if (!settled) { settled = true; reject(err('cancelled', 'Login cancelled')); } });
      if (phone) ph.value = phone.replace('+91', '');

      function setMode(m) {
        mode = m; errEl.textContent = '';
        el.querySelectorAll('.sa-mtab').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === m ? 'true' : 'false'); });
        $('.sa-reg').hidden = m !== 'register';
        $('.sa-title').innerHTML = m === 'register' ? 'Create your<br><span>account</span>' : 'Welcome<br><span>back</span>';
        $('.sa-intro').textContent = m === 'register'
          ? (opts.intro || 'Your account keeps your bookings, payments and match videos in one place. We text a 6-digit code to your phone. No password.')
          : 'Log in with the mobile number on your account. We text you a 6-digit code.';
        f1.hidden = false; f2.hidden = true; f3.hidden = true;
        setTimeout(function () { (m === 'register' ? $('#sa-nm') : ph).focus(); }, 30);
      }
      el.querySelectorAll('.sa-mtab').forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-m')); }); });
      setMode(mode);

      function busy(form, on, label) { var b = form.querySelector('.sa-go'); b.disabled = on; if (label) b.textContent = label; }
      function countdown() {
        var n = 30; resend.disabled = true; clearInterval(timer);
        timer = setInterval(function () { n--; resend.textContent = n > 0 ? 'Resend in ' + n + 's' : 'Resend code'; if (n <= 0) { clearInterval(timer); resend.disabled = false; } }, 1000);
      }
      function send() {
        errEl.textContent = '';
        if (mode === 'register') {
          if (!$('#sa-nm').value.trim()) { errEl.textContent = 'Please add your name.'; return; }
          if (!validEmail($('#sa-em').value.trim())) { errEl.textContent = 'Please check your email address.'; return; }
        }
        phone = normPhone(ph.value);
        if (!/^\+91[6-9]\d{9}$/.test(phone)) { errEl.textContent = 'Enter a 10-digit Indian mobile number.'; return; }
        busy(f1, true, 'SENDING…');
        var p = DEMO ? new Promise(function (r) { setTimeout(r, 400); })
          : sb.auth.signInWithOtp({ phone: phone, options: { channel: C.OTP_CHANNEL === 'whatsapp' ? 'whatsapp' : 'sms' } }).then(function (r) { if (r.error) throw r.error; });
        p.then(function () {
          f1.hidden = true; f2.hidden = false;
          $('.sa-intro').textContent = 'We sent a code to ' + prettyPhone(phone) + (C.OTP_CHANNEL === 'whatsapp' ? ' on WhatsApp.' : ' by SMS.') + ' It can take a few seconds.';
          code.value = ''; code.focus(); countdown();
        }, function (e) { errEl.textContent = (e && e.message) || 'Could not send the code. Please try again.'; })
          .then(function () { busy(f1, false, 'SEND CODE →'); });
      }
      function finish(pr) { clearInterval(timer); settled = true; d.close(); resolve(pr); }
      function saveDetails(name, email) {
        return api('/api/me', { method: 'POST', body: { name: name, email: email } }).then(function (j) { _profile = j.profile; return j.profile; });
      }
      f1.addEventListener('submit', function (e) { e.preventDefault(); send(); });
      resend.addEventListener('click', function () { f2.hidden = true; f1.hidden = false; send(); });
      $('.sa-change').addEventListener('click', function () { f2.hidden = true; f1.hidden = false; ph.focus(); });
      code.addEventListener('input', function () { code.value = code.value.replace(/[^0-9]/g, '').slice(0, 6); if (code.value.length === 6 && f2.requestSubmit) f2.requestSubmit(); });
      f2.addEventListener('submit', function (e) {
        e.preventDefault(); errEl.textContent = '';
        if (!/^\d{6}$/.test(code.value)) { errEl.textContent = 'The code is 6 digits.'; return; }
        busy(f2, true, 'CHECKING…');
        var p = DEMO
          ? new Promise(function (r) { setTimeout(function () { var s = demoState(); s.session = { demo: true, phone: phone }; s.profile.phone = phone; if (mode === 'register') { s.profile.name = ''; s.profile.email = ''; } DemoStore.save(s); r(); }, 400); })
          : sb.auth.verifyOtp({ phone: phone, token: code.value, type: 'sms' }).then(function (r) { if (r.error) throw r.error; });
        p.then(function () { return profile(true); }).then(function (pr) {
          pr = pr || { phone: phone };
          if (mode === 'register') {
            // New details win; an existing account just gets them updated.
            return saveDetails($('#sa-nm').value.trim(), $('#sa-em').value.trim()).then(finish);
          }
          if (pr.name && pr.email) return finish(pr);
          // Logged in but the account is missing a name or email: ask once.
          f2.hidden = true; f3.hidden = false;
          $('.sa-title').innerHTML = 'Finish your<br><span>account</span>';
          $('.sa-intro').textContent = 'You are logged in as ' + prettyPhone(phone) + '. Add your name and email so we can send receipts and payment links.';
          $('#sa-nm3').value = pr.name || ''; $('#sa-em3').value = pr.email || ''; $('#sa-nm3').focus();
          el.querySelector('.sa-mtabs').hidden = true;
        }, function (e) {
          busy(f2, false, 'VERIFY →');
          errEl.textContent = /expired|invalid|token/i.test((e && e.message) || '') ? 'That code is wrong or has expired. Check it, or tap "Resend code".' : ((e && e.message) || 'Could not verify. Please try again.');
        });
      });
      f3.addEventListener('submit', function (e) {
        e.preventDefault(); errEl.textContent = '';
        var n = $('#sa-nm3').value.trim(), m = $('#sa-em3').value.trim();
        if (!n) { errEl.textContent = 'Please add your name.'; return; }
        if (!validEmail(m)) { errEl.textContent = 'Please check your email address.'; return; }
        busy(f3, true, 'SAVING…');
        saveDetails(n, m).then(finish, function (er) { busy(f3, false, 'SAVE AND CONTINUE →'); errEl.textContent = er.message; });
      });
    });
  }
  function sendOtp(rawPhone) {
    var phone = normPhone(rawPhone);
    if (!/^\+91[6-9]\d{9}$/.test(phone)) return Promise.reject(err('invalid_phone', 'Enter a 10-digit Indian mobile number.'));
    if (DEMO) return new Promise(function (r) { setTimeout(function () { r(phone); }, 250); });
    if (!sb) return Promise.reject(err('not_configured', 'Supabase Phone Auth is not configured yet. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY and deploy backend auth endpoints to sign in.'));
    return sb.auth.signInWithOtp({ phone: phone, options: { channel: C.OTP_CHANNEL === 'whatsapp' ? 'whatsapp' : 'sms' } })
      .then(function (r) { if (r.error) throw r.error; return phone; });
  }
  function saveBasicProfile(name, email) {
    return api('/api/me', { method: 'POST', body: { name: name, email: email } })
      .then(function (j) { _profile = j.profile; return j.profile; });
  }
  function verifyOtp(rawPhone, token, opts) {
    opts = opts || {};
    var phone = normPhone(rawPhone);
    var c = String(token || '').replace(/[^0-9]/g, '');
    if (!/^\d{6}$/.test(c)) return Promise.reject(err('invalid_code', 'The code is 6 digits.'));
    var p = DEMO
      ? new Promise(function (r) { setTimeout(function () { var s = demoState(); s.session = { demo: true, phone: phone }; s.profile.phone = phone; if (opts.mode === 'register') { s.profile.name = ''; s.profile.email = ''; } DemoStore.save(s); r(); }, 250); })
      : (sb
          ? sb.auth.verifyOtp({ phone: phone, token: c, type: 'sms' }).then(function (r) { if (r.error) throw r.error; })
          : Promise.reject(err('not_configured', 'Supabase Phone Auth is not configured yet.')));
    return p.then(function () { return profile(true); }).then(function (pr) {
      if (!pr) throw err('session_unverified', 'Unable to verify your session with the backend.');
      return pr;
    });
  }
  function ensureLogin(phone, opts) {
    return getSession().then(function (s) {
      var want = phone ? normPhone(phone) : null;
      var have = s ? (DEMO ? s.phone : '+' + String((s.user && s.user.phone) || '').replace(/^\+/, '')) : null;
      if (s && (!want || want === have)) return profile();
      return (s ? logout() : Promise.resolve()).then(function () { return login(Object.assign({ phone: want }, opts || {})); });
    });
  }

  // ───────────────────────── booking
  function book(payload) {
    // The booking page makes people log in or create an account first; this is a safety net.
    return ensureLogin(payload.phone, { mode: 'register', intro: 'Create your SportsAlgo account to send this booking. Already have one? Switch to "Log in" above.' })
      .then(function () { return api('/api/bookings', { method: 'POST', body: payload }); });
  }

  // ───────────────────────── payments (Razorpay Checkout)
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(err('script_failed', 'Could not load the payment window. Check your connection.')); };
      document.head.appendChild(s);
    });
  }
  function pay(opts) {
    if (DEMO) return demoPay(opts);
    return api('/api/pay', { method: 'POST', body: opts }).then(function (o) {
      return loadScript('https://checkout.razorpay.com/v1/checkout.js').then(function () {
        return new Promise(function (resolve, reject) {
          var rz = new window.Razorpay({
            key: o.key, amount: o.amount, currency: o.currency, name: o.name, description: o.description, order_id: o.order_id,
            prefill: o.prefill, theme: { color: '#C41E1E' },
            handler: function (resp) {
              api('/api/pay-verify', { method: 'POST', body: resp }).then(function () { resolve('paid'); }, function (e) {
                // The webhook will still record it; tell the person what happened.
                toast('Payment received. It can take a minute to show here.'); resolve('paid'); console.warn(e);
              });
            },
            modal: { ondismiss: function () { resolve('cancelled'); } }
          });
          rz.on('payment.failed', function (r) { toast((r && r.error && r.error.description) || 'Payment failed. You have not been charged.'); });
          rz.open();
        });
      });
    });
  }
  function demoPay(opts) {
    var s = demoState(); var amount, label, apply;
    if (opts.videoId) {
      var v = s.videos.filter(function (x) { return x.id === opts.videoId; })[0];
      amount = v.price; label = v.title;
      apply = function () { s.bought.push(v.id); s.payments.unshift({ purpose: 'video', amount: v.price, title: v.title, status: 'paid', razorpay_payment_id: 'pay_demo' + Date.now().toString(36), paid_at: new Date().toISOString() }); };
    } else {
      var b = s.bookings.filter(function (x) { return x.ref === opts.ref; })[0]; var due = payableOf(b);
      var purpose = opts.purpose in due ? opts.purpose : Object.keys(due)[0];
      amount = due[purpose]; label = ({ advance: 'Advance', full: 'Full payment', balance: 'Balance' })[purpose] + ' · ' + b.ref;
      apply = function () { demoApplyPayment(s, b, amount, purpose); };
    }
    return new Promise(function (resolve) {
      var d = dialog('<div class="sa-ey">RAZORPAY · DEMO</div><h2>Pay <span>' + inr(amount) + '</span></h2><p>' + label.replace(/</g, '&lt;') + '</p>' +
        '<p>In the live site this opens Razorpay (UPI, cards, net banking). In demo mode nothing is charged.</p><button class="sa-go" type="button">PAY ' + inr(amount) + ' (DEMO) →</button>');
      d.onClose(function () { resolve('cancelled'); });
      d.el.querySelector('.sa-go').addEventListener('click', function () { apply(); DemoStore.save(s); d.close(); resolve('paid'); });
    });
  }

  // Fill empty form fields from the account (name, email, phone, team).
  function prefill(root) {
    return profile().then(function (p) {
      if (!p) return;
      var set = function (name, val) {
        (root || document).querySelectorAll('input[name="' + name + '"]').forEach(function (i) { if (!i.value && val) { i.value = val; } });
      };
      set('name', p.name); set('contact_name', p.name); set('email', p.email); set('team', p.team); set('phone', String(p.phone || '').replace(/^\+91/, ''));
    });
  }

  // Demo banner with quick links (demo mode only)
  if (DEMO) {
    window.addEventListener('load', function () {
      css();
      var bar = document.createElement('div');
      bar.setAttribute('role', 'note');
      bar.style.cssText = 'background:#C41E1E;color:#fff;font:12px/1.5 Inter,sans-serif;padding:8px 16px;text-align:center';
      bar.innerHTML = '<b>DEMO</b> · sample data, nothing is charged or sent · <a style="color:#fff" href="Book.dc.html">Book</a> · <a style="color:#fff" href="Account.dc.html">My account</a> · <a style="color:#fff" href="Admin.dc.html">Admin</a> · <a style="color:#fff" href="emails/index.html">Emails</a> · <a style="color:#fff" href="#" id="sa-demo-reset">Reset</a>';
      document.body.insertBefore(bar, document.body.firstChild);
      bar.querySelector('#sa-demo-reset').addEventListener('click', function (e) { e.preventDefault(); try { localStorage.removeItem('sa-demo'); } catch (x) {} if (window.SA_NAV) SA_NAV('Account.dc.html'); else location.href = 'Account.dc.html'; });
    });
  }

  window.SA = {
    enabled: DEMO || !!sb, demo: DEMO, live: !!sb,
    api: api, login: login, logout: logout, profile: profile, getSession: getSession, ensureLogin: ensureLogin,
    sendOtp: sendOtp, verifyOtp: verifyOtp, saveBasicProfile: saveBasicProfile, validEmail: validEmail,
    requireAuth: requireAuth, sanitizeRedirect: sanitizeRedirect, buildLoginUrl: buildLoginUrl,
    getPostLoginTarget: getPostLoginTarget, isProtectedRoute: isProtectedRoute, getCurrentReturnPath: getCurrentReturnPath,
    book: book, pay: pay, prefill: prefill, toast: toast,
    inr: inr, niceDate: niceDate, normPhone: normPhone, prettyPhone: prettyPhone, STATUS: STATUS, payableOf: payableOf
  };
})();
